import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';
import { Show } from '../models/Show.js';
import { ShowEpisode } from '../models/ShowEpisode.js';
import { ShowEpisodePoll, ShowEpisodePollVote } from '../models/ShowEpisodePoll.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { deriveVoterKey } from '../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from '../services/audit.service.js';
import { cacheStore } from '../config/redis.js';

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

function extractYouTubeId(rawUrl = '') {
  const input = String(rawUrl || '').trim();
  if (!input) return null;
  try {
    const parsed = new URL(input);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      const candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && YOUTUBE_ID_REGEX.test(v)) return v;
      const segs = parsed.pathname.split('/').filter(Boolean);
      if (segs.length >= 2 && ['live', 'embed', 'shorts', 'v'].includes(segs[0])) {
        return YOUTUBE_ID_REGEX.test(segs[1]) ? segs[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function resolveShowThumbnail(thumbnailUrl, videoUrl = '') {
  const custom = String(thumbnailUrl || '').trim();
  if (custom) return custom;
  const ytId = extractYouTubeId(videoUrl);
  if (ytId) return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
  return '/assets/news_debate_studio.jpg';
}

export const createShowSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(200),
    subtitle: z.string().trim().max(300).optional(),
    description: z.string().trim().max(2000).optional(),
    category: z.enum(['WATCH_ONLY', 'FAN_POLL_SHOW']).default('WATCH_ONLY'),
    subCategory: z.string().trim().max(80).optional(),
    language: z.enum(['en', 'te']).default('en'),
    host: z.string().trim().max(120).optional(),
    broadcastTime: z.string().trim().max(160).optional(),
    nextBroadcastAt: z.string().nullable().optional(),
    videoUrl: z.string().trim().optional(),
    thumbnailUrl: z.string().trim().optional(),
    featured: z.boolean().optional(),
    status: z.enum(['ACTIVE', 'UPCOMING', 'COMPLETED']).default('ACTIVE')
  })
};

export const updateShowSchema = {
  body: createShowSchema.body.partial()
};

export const createEpisodeSchema = {
  body: z.object({
    episodeNumber: z.coerce.number().int().min(1).default(1),
    title: z.string().trim().min(2).max(250),
    description: z.string().trim().max(2000).optional(),
    language: z.enum(['en', 'te']).default('en'),
    broadcastTime: z.string().trim().max(160).optional(),
    airingAt: z.string().nullable().optional(),
    videoUrl: z.string().trim().min(3),
    thumbnailUrl: z.string().trim().optional(),
    duration: z.string().trim().max(20).optional(),
    isLive: z.boolean().optional()
  })
};

export const updateEpisodeSchema = {
  body: createEpisodeSchema.body.partial()
};

export const createShowPollSchema = {
  body: z.object({
    episodeId: z.string().trim().nullable().optional(),
    question: z.string().trim().min(2).max(350),
    language: z.enum(['en', 'te']).default('en'),
    isOpen: z.boolean().optional(),
    options: z
      .array(
        z.object({
          optionId: z.string().trim().optional(),
          label: z.string().trim().min(1).max(180),
          symbol: z.string().trim().optional(),
          color: z.string().trim().optional()
        })
      )
      .min(2)
  })
};

export const updateShowPollSchema = {
  body: z.object({
    episodeId: z.string().trim().nullable().optional(),
    question: z.string().trim().min(2).max(350).optional(),
    language: z.enum(['en', 'te']).optional(),
    isOpen: z.boolean().optional(),
    options: z
      .array(
        z.object({
          optionId: z.string().trim().optional(),
          label: z.string().trim().min(1).max(180),
          symbol: z.string().trim().optional(),
          color: z.string().trim().optional()
        })
      )
      .min(2)
      .optional()
  })
};

export const voteShowPollSchema = {
  body: z.object({
    optionId: z.string().trim().min(1)
  })
};

function formatPollWithPercentages(pollDoc) {
  const plain = typeof pollDoc.toObject === 'function' ? pollDoc.toObject() : pollDoc;
  const total = plain.totalVotes || (plain.options || []).reduce((sum, o) => sum + (o.votes || 0), 0);
  return {
    ...plain,
    id: String(plain._id),
    showId: String(plain.showId),
    episodeId: plain.episodeId ? String(plain.episodeId) : null,
    totalVotes: total,
    options: (plain.options || []).map((o) => ({
      ...o,
      percent: total > 0 ? Math.round(((o.votes || 0) / total) * 1000) / 10 : 0
    }))
  };
}

async function emitShowsSync(extra = {}) {
  await Promise.all([cacheStore.clearPrefix('shows:'), cacheStore.clearPrefix('admin:dashboard:')]);
  emitSocketEvent('public', 'shows:updated', extra);
  emitSocketEvent('admin', 'shows:updated', extra);
}

export const listShows = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.category && ['WATCH_ONLY', 'FAN_POLL_SHOW'].includes(req.query.category)) {
    filter.category = req.query.category;
  }
  if (req.query.language && ['en', 'te'].includes(req.query.language)) {
    filter.language = req.query.language;
  }

  const shows = await Show.find(filter).sort({ featured: -1, displayOrder: 1, createdAt: -1 }).lean();
  const showIds = shows.map((s) => s._id);

  const [episodes, polls] = showIds.length
    ? await Promise.all([
        ShowEpisode.find({ showId: { $in: showIds } })
          .sort({ episodeNumber: -1, createdAt: -1 })
          .lean(),
        ShowEpisodePoll.find({ showId: { $in: showIds } })
          .sort({ createdAt: -1 })
          .lean()
      ])
    : [[], []];

  const voterKey = deriveVoterKey({ userId: req.user?._id, req });
  const pollIds = polls.map((p) => p._id);
  const myVoteDocs = pollIds.length
    ? await ShowEpisodePollVote.find({ pollId: { $in: pollIds }, voterKey }).lean()
    : [];

  const myVotes = {};
  for (const v of myVoteDocs) {
    myVotes[String(v.pollId)] = v.optionId;
  }

  const formattedPolls = polls.map(formatPollWithPercentages);

  return sendSuccess(res, {
    message: 'Shows fetched',
    data: {
      shows: shows.map((s) => ({ ...s, id: String(s._id) })),
      episodes: episodes.map((e) => ({ ...e, id: String(e._id), showId: String(e.showId) })),
      polls: formattedPolls,
      myVotes
    }
  });
});

export const getShowDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const show = mongoose.Types.ObjectId.isValid(id)
    ? await Show.findById(id).lean()
    : await Show.findOne({ showCode: id }).lean();
  if (!show) throw new NotFoundError('Show not found');

  const [episodes, polls] = await Promise.all([
    ShowEpisode.find({ showId: show._id }).sort({ episodeNumber: -1, createdAt: -1 }).lean(),
    ShowEpisodePoll.find({ showId: show._id }).sort({ createdAt: -1 }).lean()
  ]);

  const voterKey = deriveVoterKey({ userId: req.user?._id, req });
  const myVoteDocs = polls.length
    ? await ShowEpisodePollVote.find({ pollId: { $in: polls.map((p) => p._id) }, voterKey }).lean()
    : [];

  const myVotes = {};
  for (const v of myVoteDocs) {
    myVotes[String(v.pollId)] = v.optionId;
  }

  return sendSuccess(res, {
    data: {
      show: { ...show, id: String(show._id) },
      episodes: episodes.map((e) => ({ ...e, id: String(e._id), showId: String(e.showId) })),
      polls: polls.map(formatPollWithPercentages),
      myVotes
    }
  });
});

export const createShow = asyncHandler(async (req, res) => {
  const doc = await Show.create({
    ...req.body,
    showCode: `show_${Date.now()}_${uuidv4().slice(0, 4)}`,
    nextBroadcastAt: req.body.nextBroadcastAt ? new Date(req.body.nextBroadcastAt) : null,
    videoUrl: String(req.body.videoUrl || '').trim(),
    thumbnailUrl: resolveShowThumbnail(req.body.thumbnailUrl, req.body.videoUrl),
    subCategory:
      req.body.subCategory ||
      (req.body.category === 'WATCH_ONLY' ? 'Talk Show / Interview' : 'Fan Poll & Voting Show'),
    createdBy: req.user._id
  });

  const payload = { ...doc.toObject(), id: String(doc._id) };
  await emitShowsSync({ type: 'show-created', show: payload });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'SHOW_CREATED',
    resourceType: 'SHOW',
    resourceId: doc._id,
    req
  });

  return sendSuccess(res, { statusCode: 201, message: 'Show created', data: payload });
});

export const updateShow = asyncHandler(async (req, res) => {
  const doc = await Show.findById(req.params.id);
  if (!doc) throw new NotFoundError('Show not found');

  Object.assign(doc, {
    ...req.body,
    ...(req.body.nextBroadcastAt !== undefined
      ? { nextBroadcastAt: req.body.nextBroadcastAt ? new Date(req.body.nextBroadcastAt) : null }
      : {}),
    ...(req.body.thumbnailUrl !== undefined || req.body.videoUrl !== undefined
      ? { thumbnailUrl: resolveShowThumbnail(req.body.thumbnailUrl ?? doc.thumbnailUrl, req.body.videoUrl ?? doc.videoUrl) }
      : {})
  });
  await doc.save();

  const payload = { ...doc.toObject(), id: String(doc._id) };
  await emitShowsSync({ type: 'show-updated', show: payload });
  return sendSuccess(res, { message: 'Show updated', data: payload });
});

export const deleteShow = asyncHandler(async (req, res) => {
  const doc = await Show.findByIdAndDelete(req.params.id);
  if (!doc) throw new NotFoundError('Show not found');

  await Promise.all([
    ShowEpisode.deleteMany({ showId: doc._id }),
    ShowEpisodePoll.deleteMany({ showId: doc._id }),
    ShowEpisodePollVote.deleteMany({ showId: doc._id })
  ]);

  await emitShowsSync({ type: 'show-deleted', showId: String(doc._id) });
  return sendSuccess(res, { message: 'Show and its episodes deleted' });
});

export const createEpisode = asyncHandler(async (req, res) => {
  const show = await Show.findById(req.params.showId);
  if (!show) throw new NotFoundError('Show not found');

  const ep = await ShowEpisode.create({
    ...req.body,
    showId: show._id,
    episodeCode: `ep_${Date.now()}_${uuidv4().slice(0, 4)}`,
    airingAt: req.body.airingAt ? new Date(req.body.airingAt) : null,
    broadcastTime: req.body.broadcastTime || show.broadcastTime || '',
    thumbnailUrl: resolveShowThumbnail(req.body.thumbnailUrl, req.body.videoUrl),
    createdBy: req.user._id
  });

  const payload = { ...ep.toObject(), id: String(ep._id), showId: String(show._id) };
  await emitShowsSync({ type: 'episode-created', showId: String(show._id), episode: payload });

  return sendSuccess(res, { statusCode: 201, message: 'Episode added to show', data: payload });
});

export const updateEpisode = asyncHandler(async (req, res) => {
  const ep = await ShowEpisode.findById(req.params.episodeId);
  if (!ep) throw new NotFoundError('Episode not found');

  Object.assign(ep, {
    ...req.body,
    ...(req.body.airingAt !== undefined ? { airingAt: req.body.airingAt ? new Date(req.body.airingAt) : null } : {}),
    ...(req.body.thumbnailUrl !== undefined || req.body.videoUrl !== undefined
      ? { thumbnailUrl: resolveShowThumbnail(req.body.thumbnailUrl ?? ep.thumbnailUrl, req.body.videoUrl ?? ep.videoUrl) }
      : {})
  });
  await ep.save();

  const payload = { ...ep.toObject(), id: String(ep._id), showId: String(ep.showId) };
  await emitShowsSync({ type: 'episode-updated', showId: String(ep.showId), episode: payload });
  return sendSuccess(res, { message: 'Episode updated', data: payload });
});

export const deleteEpisode = asyncHandler(async (req, res) => {
  const ep = await ShowEpisode.findByIdAndDelete(req.params.episodeId);
  if (!ep) throw new NotFoundError('Episode not found');

  await ShowEpisodePoll.deleteMany({ episodeId: ep._id });
  await ShowEpisodePollVote.deleteMany({ episodeId: ep._id });

  await emitShowsSync({ type: 'episode-deleted', showId: String(ep.showId), episodeId: String(ep._id) });
  return sendSuccess(res, { message: 'Episode deleted' });
});

export const trackEpisodeView = asyncHandler(async (req, res) => {
  const ep = await ShowEpisode.findByIdAndUpdate(
    req.params.episodeId,
    { $inc: { views: 1 } },
    { new: true }
  ).lean();
  if (!ep) throw new NotFoundError('Episode not found');
  return sendSuccess(res, { data: { id: String(ep._id), views: ep.views } });
});

export const createShowPoll = asyncHandler(async (req, res) => {
  const show = await Show.findById(req.params.showId);
  if (!show) throw new NotFoundError('Show not found');

  if (show.category === 'WATCH_ONLY') {
    throw new BadRequestError(
      'Fan polls cannot be added to Watch-Only Talk Shows or Interviews',
      [],
      'WATCH_ONLY_SHOW'
    );
  }

  let episodeObjectId = null;
  if (req.body.episodeId) {
    const ep = await ShowEpisode.findOne({ _id: req.body.episodeId, showId: show._id }).lean();
    if (!ep) throw new NotFoundError('Episode not found for this show');
    episodeObjectId = ep._id;
  }

  const options = req.body.options.map((o, idx) => ({
    optionId: o.optionId || `opt_${idx + 1}_${uuidv4().slice(0, 4)}`,
    label: o.label.trim(),
    symbol: o.symbol || '🗳️',
    color: o.color || '#F5C754',
    votes: 0
  }));

  const poll = await ShowEpisodePoll.create({
    showId: show._id,
    episodeId: episodeObjectId,
    question: req.body.question.trim(),
    language: req.body.language || show.language || 'en',
    isOpen: req.body.isOpen !== false,
    options,
    totalVotes: 0,
    createdBy: req.user._id
  });

  const payload = formatPollWithPercentages(poll);
  await emitShowsSync({ type: 'poll-created', showId: String(show._id), episodeId: payload.episodeId, poll: payload });

  return sendSuccess(res, { statusCode: 201, message: 'Episode fan poll created', data: payload });
});

export const updateShowPoll = asyncHandler(async (req, res) => {
  const poll = await ShowEpisodePoll.findById(req.params.pollId);
  if (!poll) throw new NotFoundError('Episode poll not found');

  if (req.body.question !== undefined) poll.question = req.body.question.trim();
  if (req.body.language !== undefined) poll.language = req.body.language;
  if (req.body.isOpen !== undefined) poll.isOpen = Boolean(req.body.isOpen);
  if (req.body.episodeId !== undefined) poll.episodeId = req.body.episodeId || null;

  await poll.save();
  const payload = formatPollWithPercentages(poll);
  await emitShowsSync({ type: 'poll-updated', showId: String(poll.showId), poll: payload });
  return sendSuccess(res, { message: 'Episode poll updated', data: payload });
});

export const deleteShowPoll = asyncHandler(async (req, res) => {
  const poll = await ShowEpisodePoll.findByIdAndDelete(req.params.pollId);
  if (!poll) throw new NotFoundError('Episode poll not found');
  await ShowEpisodePollVote.deleteMany({ pollId: poll._id });
  await emitShowsSync({ type: 'poll-deleted', showId: String(poll.showId), pollId: String(poll._id) });
  return sendSuccess(res, { message: 'Episode poll deleted' });
});

export const voteShowPoll = asyncHandler(async (req, res) => {
  const poll = await ShowEpisodePoll.findById(req.params.pollId);
  if (!poll) throw new NotFoundError('Episode poll not found');

  const parentShow = await Show.findById(poll.showId).select('category title').lean();
  if (parentShow?.category === 'WATCH_ONLY') {
    throw new BadRequestError('This show is watch-only and does not accept votes');
  }
  if (!poll.isOpen) {
    throw new BadRequestError('Voting on this episode poll is closed');
  }

  const validOpt = poll.options.find((o) => o.optionId === req.body.optionId);
  if (!validOpt) {
    throw new BadRequestError('Invalid poll option selected');
  }

  const voterKey = deriveVoterKey({ userId: req.user?._id, req });
  try {
    await ShowEpisodePollVote.create({
      pollId: poll._id,
      showId: poll.showId,
      episodeId: poll.episodeId || null,
      optionId: validOpt.optionId,
      voterKey
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new ConflictError('You have already voted on this episode poll and your vote cannot be changed');
    }
    throw err;
  }

  const updated = await ShowEpisodePoll.findOneAndUpdate(
    { _id: poll._id, 'options.optionId': validOpt.optionId },
    { $inc: { 'options.$.votes': 1, totalVotes: 1 } },
    { new: true }
  );

  await CustomerActivity.create({
    userId: req.user?._id || null,
    type: 'boss-house',
    title: 'Shows Episode Fan Poll Vote',
    detail: `Viewer voted "${validOpt.label}" on "${poll.question}"`,
    location: parentShow?.title || 'Now9 Shows',
    icon: '🎬',
    badgeColor: 'amber',
    badgeText: 'Show Fan Poll'
  });

  const payload = formatPollWithPercentages(updated || poll);
  await clearAndBroadcastShowVote(payload);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Episode fan poll vote recorded',
    data: { poll: payload, chosenOptionId: validOpt.optionId }
  });
});

async function clearAndBroadcastShowVote(pollPayload) {
  await Promise.all([cacheStore.clearPrefix('shows:'), cacheStore.clearPrefix('admin:dashboard:')]);
  const eventPayload = {
    type: 'poll-voted',
    showId: pollPayload.showId,
    episodeId: pollPayload.episodeId,
    pollId: pollPayload.id,
    poll: pollPayload
  };
  emitSocketEvent(`show:${pollPayload.showId}`, 'shows:poll-voted', eventPayload);
  emitSocketEvent('public', 'shows:poll-voted', eventPayload);
  emitSocketEvent('public', 'shows:updated', eventPayload);
  emitSocketEvent('admin', 'shows:poll-voted', eventPayload);
}
