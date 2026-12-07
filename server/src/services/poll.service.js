import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';
import { Poll } from '../models/Poll.js';
import { Vote } from '../models/Vote.js';
import { SiteSetting } from '../models/SiteSetting.js';
import { ROLES, SURVEY_STATUS, SURVEY_STATUS_TRANSITIONS } from '../constants/roles.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError
} from '../utils/ApiError.js';
import { slugify } from '../utils/slug.js';
import { deriveVoterKey, escapeCsvCell } from '../utils/crypto.js';
import { cacheStore } from '../config/redis.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from './audit.service.js';

function normalizeOptions(options = []) {
  return options.map((opt, idx) => ({
    ...opt,
    optionId: opt.optionId || `opt_${idx + 1}_${uuidv4().slice(0, 4)}`,
    displayOrder: opt.displayOrder ?? idx
  }));
}

export function isPollOpen(poll, now = new Date()) {
  if (poll.status === SURVEY_STATUS.SCHEDULED && poll.startDate && now >= poll.startDate) {
    if (!poll.endDate || now <= poll.endDate) return true;
  }
  if (poll.status !== SURVEY_STATUS.PUBLISHED) return false;
  if (poll.startDate && now < poll.startDate) return false;
  if (poll.endDate && now > poll.endDate) return false;
  return true;
}

export async function createPoll(payload, user, req) {
  const baseSlug = payload.slug ? slugify(payload.slug) : slugify(payload.title);
  const existing = await Poll.findOne({ slug: baseSlug });
  const slug = existing ? `${baseSlug}-${uuidv4().slice(0, 6)}` : baseSlug;

  const poll = await Poll.create({
    ...payload,
    slug,
    createdBy: user._id,
    options: normalizeOptions(payload.options),
    status: SURVEY_STATUS.DRAFT
  });

  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'POLL_CREATED',
    resourceType: 'POLL',
    resourceId: poll._id,
    req
  });

  return poll;
}

export async function transitionPollStatus(pollId, nextStatus, user, req, extra = {}) {
  const poll = await Poll.findById(pollId);
  if (!poll) throw new NotFoundError('Poll not found');

  const isOwner = String(poll.createdBy) === String(user._id);
  if (user.role !== ROLES.SUPER_ADMIN && user.role !== ROLES.ADMIN && !isOwner) {
    throw new ForbiddenError('Not authorized to modify this poll');
  }

  const allowed = SURVEY_STATUS_TRANSITIONS[poll.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new BadRequestError(`Cannot transition poll from ${poll.status} to ${nextStatus}`);
  }

  poll.status = nextStatus;
  if (extra.startDate) poll.startDate = new Date(extra.startDate);
  if (extra.endDate !== undefined) poll.endDate = extra.endDate ? new Date(extra.endDate) : null;
  if (nextStatus === SURVEY_STATUS.PUBLISHED && !poll.publishedAt) {
    poll.publishedAt = new Date();
  }

  await poll.save();
  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: `POLL_STATUS_${nextStatus}`,
    resourceType: 'POLL',
    resourceId: poll._id,
    req
  });

  return poll;
}

export async function castPollVote({ pollId, selectedOptionIds, anonymousIdentifier, req }) {
  const poll = await Poll.findById(pollId);
  if (!poll) throw new NotFoundError('Poll not found');

  if (!isPollOpen(poll)) {
    throw new BadRequestError('Poll is closed or not active', [], 'POLL_CLOSED');
  }

  if (!poll.allowAnonymous && !req.user) {
    throw new ForbiddenError('Authentication is required to vote in this poll');
  }

  const uniqueSelected = [...new Set(selectedOptionIds)];
  if (!poll.allowMultipleSelections && uniqueSelected.length > 1) {
    throw new BadRequestError('Multiple selections are not permitted for this poll');
  }

  const validOptionIds = new Set(poll.options.map((o) => o.optionId));
  for (const optId of uniqueSelected) {
    if (!validOptionIds.has(optId)) {
      throw new BadRequestError(`Invalid option ID: ${optId}`, [], 'INVALID_POLL_OPTION');
    }
  }

  const voterKey = deriveVoterKey({
    userId: req.user?._id,
    anonymousIdentifier,
    req
  });

  let vote;
  try {
    vote = await Vote.create({
      pollId: poll._id,
      userId: req.user?._id || null,
      anonymousIdentifier: anonymousIdentifier || '',
      voterKey,
      selectedOptionIds: uniqueSelected
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new ConflictError('Duplicate vote is not permitted for this poll', 'DUPLICATE_VOTE');
    }
    throw err;
  }

  await Poll.updateOne({ _id: poll._id }, { $inc: { totalVotes: 1, trendingScore: 1 } });
  await Promise.all([
    cacheStore.del(`poll_results:${poll._id}`),
    cacheStore.del('public:stats'),
    cacheStore.del('public:home'),
    cacheStore.clearPrefix('admin:dashboard:')
  ]);

  const results = await calculatePollResults(poll._id);
  emitSocketEvent(`poll:${poll._id}`, 'poll:voted', results);
  emitSocketEvent('admin', 'poll:voted', results);

  return { vote, results };
}

export async function calculatePollResults(pollId) {
  const cached = await cacheStore.get(`poll_results:${pollId}`);
  if (cached) return cached;

  const poll = await Poll.findById(pollId).lean();
  if (!poll) throw new NotFoundError('Poll not found');

  const agg = await Vote.aggregate([
    { $match: { pollId: new mongoose.Types.ObjectId(pollId) } },
    { $unwind: '$selectedOptionIds' },
    { $group: { _id: '$selectedOptionIds', votes: { $sum: 1 } } }
  ]);

  const totalBallots = await Vote.countDocuments({ pollId });
  const countMap = new Map(agg.map((item) => [item._id, item.votes]));

  const options = poll.options.map((opt) => {
    const votes = countMap.get(opt.optionId) || 0;
    const percent = totalBallots > 0 ? Math.round((votes / totalBallots) * 1000) / 10 : 0;
    return {
      optionId: opt.optionId,
      label: opt.label,
      teluguLabel: opt.teluguLabel,
      symbol: opt.symbol,
      color: opt.color,
      votes,
      percent
    };
  });

  const payload = {
    pollId: poll._id,
    title: poll.title,
    status: poll.status,
    totalVotes: totalBallots,
    options
  };

  await cacheStore.set(`poll_results:${pollId}`, payload, 15);
  return payload;
}

export async function getAuthorizedPollResults(pollId, req) {
  const poll = await Poll.findById(pollId).lean();
  if (!poll) throw new NotFoundError('Poll not found');

  const isPrivileged = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SURVEY_CREATOR].includes(req.user.role);
  if (!isPrivileged) {
    const siteSetting = await SiteSetting.findOne({ key: 'default' }).lean();
    if (siteSetting?.resultsEmbargoActive || poll.resultVisibility === 'ADMIN_ONLY') {
      throw new ForbiddenError('Poll results are restricted under results embargo', 'RESULTS_EMBARGOED');
    }
    if (poll.resultVisibility === 'AFTER_VOTE') {
      const voterKey = deriveVoterKey({ userId: req.user?._id, req });
      const hasVoted = await Vote.exists({ pollId: poll._id, voterKey });
      if (!hasVoted) {
        throw new ForbiddenError('Vote first to view poll results', 'VOTE_REQUIRED_FOR_RESULTS');
      }
    }
  }

  return calculatePollResults(pollId);
}

export async function getPollAnalytics(pollId) {
  const [results, dailyTrend] = await Promise.all([
    calculatePollResults(pollId),
    Vote.aggregate([
      { $match: { pollId: new mongoose.Types.ObjectId(pollId) } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          votes: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ])
  ]);

  const sortedOptions = [...results.options].sort((a, b) => b.votes - a.votes);
  return {
    ...results,
    leadingOption: sortedOptions[0] || null,
    dailyTrend: dailyTrend.map((d) => ({ date: d._id, votes: d.votes }))
  };
}

export async function buildPollCsvExport(pollId) {
  const results = await calculatePollResults(pollId);
  const headers = ['OptionID', 'OptionLabel', 'Votes', 'Percentage'];
  const rows = results.options.map((opt) => [
    escapeCsvCell(opt.optionId),
    escapeCsvCell(opt.label),
    escapeCsvCell(opt.votes),
    escapeCsvCell(`${opt.percent}%`)
  ]);
  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}
