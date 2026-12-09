import { z } from 'zod';
import { VideoReel } from '../models/VideoReel.js';
import { Reaction } from '../models/Reaction.js';
import { Comment } from '../models/Comment.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { MODERATION_STATUS, ROLES } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { buildSafeRegex, parsePagination } from '../utils/pagination.js';
import { deriveVoterKey } from '../utils/crypto.js';
import { ForbiddenError, NotFoundError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from '../services/audit.service.js';
import { cacheStore } from '../config/redis.js';

export const createVideoSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(250),
    caption: z.string().trim().max(1500).optional(),
    language: z.enum(['en', 'te']).optional(),
    authorName: z.string().trim().max(100).optional(),
    authorHandle: z.string().trim().max(100).optional(),
    role: z.string().trim().max(60).optional(),
    category: z.string().trim().max(60).optional(),
    topic: z.string().trim().max(120).optional(),
    location: z.string().trim().max(150).optional(),
    district: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    duration: z.string().trim().max(20).optional(),
    videoUrl: z.string().min(1),
    thumbnailUrl: z.string().optional()
  })
};

export const videoCommentSchema = {
  body: z.object({
    authorName: z.string().trim().max(100).optional(),
    content: z.string().trim().min(1).max(1000)
  })
};

export const moderateVideoSchema = {
  body: z.object({
    moderationStatus: z.enum(Object.values(MODERATION_STATUS))
  })
};

export const listVideos = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'likes', 'views']);
  const isPrivileged = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role);

  const filter = {};
  if (!isPrivileged) {
    filter.moderationStatus = MODERATION_STATUS.APPROVED;
  } else if (req.query.moderationStatus) {
    filter.moderationStatus = req.query.moderationStatus;
  }

  if (req.query.category && req.query.category !== 'All') filter.category = req.query.category;
  if (req.query.district) filter.district = req.query.district;
  if (req.query.language && ['en', 'te'].includes(req.query.language)) filter.language = req.query.language;
  const searchRegex = buildSafeRegex(req.query.search);
  if (searchRegex) {
    filter.$or = [{ title: searchRegex }, { caption: searchRegex }, { district: searchRegex }];
  }

  const [items, total] = await Promise.all([
    VideoReel.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    VideoReel.countDocuments(filter)
  ]);

  const videoIds = items.map((v) => String(v._id));
  const comments = await Comment.find({
    resourceType: 'VIDEO',
    resourceId: { $in: videoIds },
    moderationStatus: MODERATION_STATUS.APPROVED
  })
    .sort({ createdAt: 1 })
    .lean();

  const commentsByVideo = new Map();
  for (const c of comments) {
    const arr = commentsByVideo.get(c.resourceId) || [];
    arr.push({
      id: c._id,
      user: c.authorName,
      text: c.content,
      time: new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
    commentsByVideo.set(c.resourceId, arr);
  }

  const enriched = items.map((v) => ({
    ...v,
    id: String(v._id),
    comments: commentsByVideo.get(String(v._id)) || []
  }));

  return sendPaginated(res, { message: 'Video reels fetched', data: enriched, page, limit, total });
});

export const createVideo = asyncHandler(async (req, res) => {
  const authorName = req.body.authorName || req.user?.fullName || 'Citizen Voice';
  const video = await VideoReel.create({
    ...req.body,
    authorName,
    authorHandle: req.body.authorHandle || `@${authorName.toLowerCase().replace(/\s+/g, '_')}`,
    createdBy: req.user?._id || null,
    moderationStatus: MODERATION_STATUS.APPROVED
  });

  await CustomerActivity.create({
    userId: req.user?._id || null,
    type: 'community',
    title: 'Uploaded Common Talks Video (Reel)',
    detail: `Citizen posted video: "${video.title}" (${video.location})`,
    location: video.location,
    icon: '📹',
    badgeColor: 'rose',
    badgeText: 'Common Talks Video'
  });

  await Promise.all([cacheStore.clearPrefix('videos:'), cacheStore.clearPrefix('social:'), cacheStore.clearPrefix('admin:dashboard:')]);
  emitSocketEvent('public', 'video:uploaded', video);
  return sendSuccess(res, { statusCode: 201, message: 'Video reel published', data: video });
});

export const toggleVideoLike = asyncHandler(async (req, res) => {
  const video = await VideoReel.findById(req.params.id);
  if (!video) throw new NotFoundError('Video reel not found');

  const voterKey = deriveVoterKey({ userId: req.user?._id, req });
  const existing = await Reaction.findOne({
    voterKey,
    resourceType: 'VIDEO',
    resourceId: String(video._id)
  });

  let liked;
  if (existing) {
    await existing.deleteOne();
    video.likes = Math.max(0, video.likes - 1);
    liked = false;
  } else {
    await Reaction.create({
      userId: req.user?._id || null,
      voterKey,
      resourceType: 'VIDEO',
      resourceId: String(video._id),
      reactionType: 'LIKE'
    });
    video.likes += 1;
    liked = true;
  }
  await video.save();

  return sendSuccess(res, {
    message: liked ? 'Video liked' : 'Like removed',
    data: { videoId: video._id, likes: video.likes, liked }
  });
});

export const addVideoComment = asyncHandler(async (req, res) => {
  const video = await VideoReel.findById(req.params.id);
  if (!video) throw new NotFoundError('Video reel not found');

  const comment = await Comment.create({
    userId: req.user?._id || null,
    authorName: req.body.authorName || req.user?.fullName || 'Citizen',
    resourceType: 'VIDEO',
    resourceId: String(video._id),
    content: req.body.content,
    moderationStatus: MODERATION_STATUS.APPROVED
  });

  return sendSuccess(res, { statusCode: 201, message: 'Comment added', data: comment });
});

export const moderateVideo = asyncHandler(async (req, res) => {
  const video = await VideoReel.findByIdAndUpdate(
    req.params.id,
    { $set: { moderationStatus: req.body.moderationStatus } },
    { new: true }
  );
  if (!video) throw new NotFoundError('Video reel not found');

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'VIDEO_MODERATED',
    resourceType: 'VIDEO',
    resourceId: video._id,
    changes: req.body,
    req
  });

  return sendSuccess(res, { message: 'Video moderation status updated', data: video });
});

export const deleteVideo = asyncHandler(async (req, res) => {
  const video = await VideoReel.findById(req.params.id);
  if (!video) throw new NotFoundError('Video reel not found');

  const isOwner = video.createdBy && String(video.createdBy) === String(req.user._id);
  const isAdmin = [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role);
  if (!isOwner && !isAdmin) {
    throw new ForbiddenError('Not authorized to delete this video');
  }

  await video.deleteOne();
  await Comment.deleteMany({ resourceType: 'VIDEO', resourceId: String(req.params.id) });
  await Promise.all([cacheStore.clearPrefix('videos:'), cacheStore.clearPrefix('social:'), cacheStore.clearPrefix('admin:dashboard:')]);
  emitSocketEvent('public', 'video:uploaded', { deletedId: req.params.id });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'VIDEO_DELETED',
    resourceType: 'VIDEO',
    resourceId: req.params.id,
    req
  });

  return sendSuccess(res, { message: 'Video reel deleted' });
});
