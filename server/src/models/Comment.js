import mongoose from 'mongoose';
import { MODERATION_STATUS } from '../constants/roles.js';

const commentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    authorName: { type: String, trim: true, default: 'Citizen' },
    resourceType: {
      type: String,
      enum: ['SURVEY', 'POLL', 'VIDEO', 'NEWS', 'BROADCAST', 'SOCIAL_POST'],
      required: true,
      index: true
    },
    resourceId: { type: String, required: true, index: true },
    parentCommentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null },
    content: { type: String, required: true, trim: true, maxlength: 1000 },
    moderationStatus: {
      type: String,
      enum: Object.values(MODERATION_STATUS),
      default: MODERATION_STATUS.APPROVED,
      index: true
    }
  },
  { timestamps: true }
);

commentSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });

export const Comment = mongoose.model('Comment', commentSchema);
