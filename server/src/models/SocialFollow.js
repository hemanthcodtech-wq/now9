import mongoose from 'mongoose';

const socialFollowSchema = new mongoose.Schema(
  {
    followerKey: { type: String, required: true, index: true },
    followerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    targetHandle: { type: String, required: true, trim: true, lowercase: true, index: true },
    targetName: { type: String, trim: true, default: '' }
  },
  { timestamps: true }
);

socialFollowSchema.index({ followerKey: 1, targetHandle: 1 }, { unique: true });

export const SocialFollow = mongoose.model('SocialFollow', socialFollowSchema);
