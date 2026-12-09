import { Poll } from '../models/Poll.js';
import { Vote } from '../models/Vote.js';
import { Category } from '../models/Category.js';
import { ROLES, SURVEY_STATUS } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { buildSafeRegex, parsePagination } from '../utils/pagination.js';
import { deriveVoterKey } from '../utils/crypto.js';
import { ForbiddenError, NotFoundError } from '../utils/ApiError.js';
import * as pollService from '../services/poll.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export const listPolls = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'publishedAt', 'totalVotes', 'trendingScore']);
  const isPrivileged = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SURVEY_CREATOR].includes(req.user.role);

  const filter = {};
  const now = new Date();
  if (!isPrivileged || req.query.publicOnly === 'true') {
    filter.visibility = 'PUBLIC';
    filter.$and = [
      {
        $or: [
          { status: SURVEY_STATUS.PUBLISHED },
          { status: SURVEY_STATUS.SCHEDULED, startDate: { $lte: now } }
        ]
      },
      { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $gte: now } }] }
    ];
  } else if (req.query.status) {
    filter.status = req.query.status;
  }

  if (req.query.category) {
    const cat = await Category.findOne({ slug: String(req.query.category).toLowerCase() }).lean();
    if (cat) filter.categoryId = cat._id;
  } else if (req.query.categoryId) {
    filter.categoryId = req.query.categoryId;
  }

  if (req.query.featured === 'true') filter.featured = true;
  if (req.query.constituencyKey) filter.constituencyKey = req.query.constituencyKey;
  if (req.query.language && ['en', 'te'].includes(req.query.language)) filter.language = req.query.language;

  const searchRegex = buildSafeRegex(req.query.search);
  if (searchRegex) {
    filter.$or = [{ title: searchRegex }, { description: searchRegex }, { tags: searchRegex }];
  }

  const [items, total] = await Promise.all([
    Poll.find(filter).populate('categoryId', 'name slug').sort(sort).skip(skip).limit(limit).lean(),
    Poll.countDocuments(filter)
  ]);

  return sendPaginated(res, { message: 'Polls fetched', data: items, page, limit, total });
});

export const listFeaturedPolls = asyncHandler(async (_req, res) => {
  const items = await Poll.find({ status: SURVEY_STATUS.PUBLISHED, visibility: 'PUBLIC', featured: true })
    .sort({ publishedAt: -1 })
    .limit(10)
    .lean();
  return sendSuccess(res, { data: items });
});

export const listTrendingPolls = asyncHandler(async (_req, res) => {
  const items = await Poll.find({ status: SURVEY_STATUS.PUBLISHED, visibility: 'PUBLIC' })
    .sort({ totalVotes: -1, trendingScore: -1 })
    .limit(10)
    .lean();
  return sendSuccess(res, { data: items });
});

export const listUpcomingPolls = asyncHandler(async (_req, res) => {
  const items = await Poll.find({
    status: SURVEY_STATUS.SCHEDULED,
    visibility: 'PUBLIC',
    startDate: { $gt: new Date() }
  })
    .sort({ startDate: 1 })
    .limit(10)
    .lean();
  return sendSuccess(res, { data: items });
});

export const listCompletedPolls = asyncHandler(async (_req, res) => {
  const items = await Poll.find({ status: SURVEY_STATUS.CLOSED, visibility: 'PUBLIC' })
    .sort({ updatedAt: -1 })
    .limit(20)
    .lean();
  return sendSuccess(res, { data: items });
});

export const getPollBySlug = asyncHandler(async (req, res) => {
  const poll = await Poll.findOne({ slug: req.params.slug }).populate('categoryId', 'name slug').lean();
  if (!poll) throw new NotFoundError('Poll not found');
  return sendSuccess(res, { data: poll });
});

export const getPoll = asyncHandler(async (req, res) => {
  const poll = await Poll.findById(req.params.id).populate('categoryId', 'name slug').lean();
  if (!poll) throw new NotFoundError('Poll not found');
  return sendSuccess(res, { data: poll });
});

export const createPoll = asyncHandler(async (req, res) => {
  const poll = await pollService.createPoll(req.body, req.user, req);
  return sendSuccess(res, { statusCode: 201, message: 'Poll created', data: poll });
});

export const updatePoll = asyncHandler(async (req, res) => {
  const poll = await Poll.findById(req.params.id);
  if (!poll) throw new NotFoundError('Poll not found');
  const isOwner = String(poll.createdBy) === String(req.user._id);
  if (![ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role) && !isOwner) {
    throw new ForbiddenError('Not authorized to modify this poll');
  }
  const updates = { ...req.body };
  delete updates.status;
  delete updates.totalVotes;
  delete updates.createdBy;
  Object.assign(poll, updates);
  await poll.save();
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'POLL_UPDATED',
    resourceType: 'POLL',
    resourceId: poll._id,
    req
  });
  return sendSuccess(res, { message: 'Poll updated', data: poll });
});

export const deletePoll = asyncHandler(async (req, res) => {
  const poll = await Poll.findById(req.params.id);
  if (!poll) throw new NotFoundError('Poll not found');
  const voteCount = await Vote.countDocuments({ pollId: poll._id });
  if (voteCount > 0) {
    poll.status = SURVEY_STATUS.ARCHIVED;
    await poll.save();
    return sendSuccess(res, { message: 'Poll archived due to existing votes', data: poll });
  }
  await poll.deleteOne();
  return sendSuccess(res, { message: 'Poll deleted' });
});

export const publishPoll = asyncHandler(async (req, res) => {
  const poll = await pollService.transitionPollStatus(req.params.id, SURVEY_STATUS.PUBLISHED, req.user, req);
  return sendSuccess(res, { message: 'Poll published', data: poll });
});

export const schedulePoll = asyncHandler(async (req, res) => {
  const poll = await pollService.transitionPollStatus(req.params.id, SURVEY_STATUS.SCHEDULED, req.user, req, req.body);
  return sendSuccess(res, { message: 'Poll scheduled', data: poll });
});

export const pausePoll = asyncHandler(async (req, res) => {
  const poll = await pollService.transitionPollStatus(req.params.id, SURVEY_STATUS.PAUSED, req.user, req);
  return sendSuccess(res, { message: 'Poll paused', data: poll });
});

export const resumePoll = asyncHandler(async (req, res) => {
  const poll = await pollService.transitionPollStatus(req.params.id, SURVEY_STATUS.PUBLISHED, req.user, req);
  return sendSuccess(res, { message: 'Poll resumed', data: poll });
});

export const closePoll = asyncHandler(async (req, res) => {
  const poll = await pollService.transitionPollStatus(req.params.id, SURVEY_STATUS.CLOSED, req.user, req);
  return sendSuccess(res, { message: 'Poll closed', data: poll });
});

export const archivePoll = asyncHandler(async (req, res) => {
  const poll = await pollService.transitionPollStatus(req.params.id, SURVEY_STATUS.ARCHIVED, req.user, req);
  return sendSuccess(res, { message: 'Poll archived', data: poll });
});

export const votePoll = asyncHandler(async (req, res) => {
  const result = await pollService.castPollVote({
    pollId: req.params.id,
    selectedOptionIds: req.body.selectedOptionIds,
    anonymousIdentifier: req.body.anonymousIdentifier,
    req
  });
  return sendSuccess(res, { statusCode: 201, message: 'Vote recorded successfully', data: result });
});

export const getMyVote = asyncHandler(async (req, res) => {
  const voterKey = deriveVoterKey({ userId: req.user?._id, req });
  const vote = await Vote.findOne({ pollId: req.params.id, voterKey }).lean();
  return sendSuccess(res, { data: { voted: Boolean(vote), vote } });
});

export const getPollResults = asyncHandler(async (req, res) => {
  const results = await pollService.getAuthorizedPollResults(req.params.id, req);
  return sendSuccess(res, { data: results });
});

export const getPollAnalytics = asyncHandler(async (req, res) => {
  const analytics = await pollService.getPollAnalytics(req.params.id);
  return sendSuccess(res, { data: analytics });
});

export const exportPollResults = asyncHandler(async (req, res) => {
  const csv = await pollService.buildPollCsvExport(req.params.id);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="poll-${req.params.id}.csv"`);
  return res.status(200).send(csv);
});
