import { z } from 'zod';
import { Comment } from '../models/Comment.js';
import { Reaction } from '../models/Reaction.js';
import { Bookmark } from '../models/Bookmark.js';
import { Report } from '../models/Report.js';
import { MODERATION_STATUS, ROLES } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { parsePagination } from '../utils/pagination.js';
import { deriveVoterKey } from '../utils/crypto.js';
import { ForbiddenError, NotFoundError } from '../utils/ApiError.js';

export const commentSchema = {
  body: z.object({
    resourceType: z.enum(['SURVEY', 'POLL', 'VIDEO', 'NEWS', 'BROADCAST']),
    resourceId: z.string().min(1),
    parentCommentId: z.string().nullable().optional(),
    content: z.string().trim().min(1).max(1000)
  })
};

export const updateCommentSchema = {
  body: z.object({
    content: z.string().trim().min(1).max(1000).optional(),
    moderationStatus: z.enum(Object.values(MODERATION_STATUS)).optional()
  })
};

export const reactionSchema = {
  body: z.object({
    resourceType: z.enum(['SURVEY', 'POLL', 'VIDEO', 'NEWS', 'COMMENT']),
    resourceId: z.string().min(1),
    reactionType: z.enum(['LIKE', 'LOVE', 'SUPPORT', 'INSIGHTFUL']).default('LIKE')
  })
};

export const bookmarkSchema = {
  body: z.object({
    resourceType: z.enum(['SURVEY', 'POLL', 'VIDEO', 'NEWS']),
    resourceId: z.string().min(1)
  })
};

export const reportSchema = {
  body: z.object({
    resourceType: z.enum(['SURVEY', 'POLL', 'VIDEO', 'COMMENT', 'NEWS']),
    resourceId: z.string().min(1),
    reason: z.string().trim().min(2).max(200),
    description: z.string().trim().max(1000).optional()
  })
};

export const listComments = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt']);
  const filter = { moderationStatus: MODERATION_STATUS.APPROVED };
  if (req.query.resourceType) filter.resourceType = req.query.resourceType;
  if (req.query.resourceId) filter.resourceId = req.query.resourceId;

  const [items, total] = await Promise.all([
    Comment.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Comment.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const createComment = asyncHandler(async (req, res) => {
  const comment = await Comment.create({
    userId: req.user._id,
    authorName: req.user.fullName,
    ...req.body,
    moderationStatus: MODERATION_STATUS.APPROVED
  });
  return sendSuccess(res, { statusCode: 201, message: 'Comment posted', data: comment });
});

export const updateComment = asyncHandler(async (req, res) => {
  const comment = await Comment.findById(req.params.id);
  if (!comment) throw new NotFoundError('Comment not found');
  const isOwner = String(comment.userId) === String(req.user._id);
  const isAdmin = [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role);
  if (!isOwner && !isAdmin) throw new ForbiddenError('Not authorized to edit this comment');

  if (req.body.content && isOwner) comment.content = req.body.content;
  if (req.body.moderationStatus && isAdmin) comment.moderationStatus = req.body.moderationStatus;
  await comment.save();
  return sendSuccess(res, { message: 'Comment updated', data: comment });
});

export const deleteComment = asyncHandler(async (req, res) => {
  const comment = await Comment.findById(req.params.id);
  if (!comment) throw new NotFoundError('Comment not found');
  const isOwner = String(comment.userId) === String(req.user._id);
  const isAdmin = [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role);
  if (!isOwner && !isAdmin) throw new ForbiddenError('Not authorized to delete this comment');
  await comment.deleteOne();
  return sendSuccess(res, { message: 'Comment deleted' });
});

export const upsertReaction = asyncHandler(async (req, res) => {
  const voterKey = deriveVoterKey({ userId: req.user?._id, req });
  const reaction = await Reaction.findOneAndUpdate(
    {
      voterKey,
      resourceType: req.body.resourceType,
      resourceId: req.body.resourceId
    },
    {
      $set: {
        userId: req.user?._id || null,
        reactionType: req.body.reactionType
      }
    },
    { new: true, upsert: true }
  );
  return sendSuccess(res, { statusCode: 201, message: 'Reaction saved', data: reaction });
});

export const deleteReaction = asyncHandler(async (req, res) => {
  const reaction = await Reaction.findById(req.params.id);
  if (!reaction) throw new NotFoundError('Reaction not found');
  if (reaction.userId && req.user && String(reaction.userId) !== String(req.user._id)) {
    throw new ForbiddenError('Not authorized to remove this reaction');
  }
  await reaction.deleteOne();
  return sendSuccess(res, { message: 'Reaction removed' });
});

export const listBookmarks = asyncHandler(async (req, res) => {
  const items = await Bookmark.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
  return sendSuccess(res, { data: items });
});

export const createBookmark = asyncHandler(async (req, res) => {
  const bookmark = await Bookmark.findOneAndUpdate(
    {
      userId: req.user._id,
      resourceType: req.body.resourceType,
      resourceId: req.body.resourceId
    },
    { $setOnInsert: { userId: req.user._id, ...req.body } },
    { new: true, upsert: true }
  );
  return sendSuccess(res, { statusCode: 201, message: 'Bookmarked', data: bookmark });
});

export const deleteBookmark = asyncHandler(async (req, res) => {
  const deleted = await Bookmark.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
  if (!deleted) throw new NotFoundError('Bookmark not found');
  return sendSuccess(res, { message: 'Bookmark removed' });
});

export const submitReport = asyncHandler(async (req, res) => {
  const report = await Report.create({
    reportedBy: req.user?._id || null,
    reporterKey: deriveVoterKey({ userId: req.user?._id, req }),
    ...req.body
  });
  return sendSuccess(res, { statusCode: 201, message: 'Report submitted for moderation review', data: report });
});
