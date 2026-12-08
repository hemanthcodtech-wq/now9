import mongoose from 'mongoose';

const reactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    voterKey: { type: String, required: true },
    resourceType: {
      type: String,
      enum: ['SURVEY', 'POLL', 'VIDEO', 'NEWS', 'COMMENT', 'SOCIAL_POST'],
      required: true
    },
    resourceId: { type: String, required: true },
    reactionType: {
      type: String,
      enum: ['LIKE', 'LOVE', 'SUPPORT', 'INSIGHTFUL'],
      default: 'LIKE'
    }
  },
  { timestamps: true }
);

reactionSchema.index({ voterKey: 1, resourceType: 1, resourceId: 1 }, { unique: true });

export const Reaction = mongoose.model('Reaction', reactionSchema);
