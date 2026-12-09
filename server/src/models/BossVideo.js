import mongoose from 'mongoose';

const bossVideoSchema = new mongoose.Schema(
  {
    videoCode: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 250 },
    description: { type: String, trim: true, default: '', maxlength: 1500 },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    videoType: {
      type: String,
      enum: ['LIVE_STREAM', 'EPISODE', 'TASK_CLIP', 'ELIMINATION', 'PROMO'],
      default: 'EPISODE'
    },
    videoUrl: { type: String, required: true, trim: true },
    thumbnailUrl: { type: String, trim: true, default: '' },
    duration: { type: String, trim: true, default: '04:15' },
    isLive: { type: Boolean, default: false, index: true },
    views: { type: Number, default: 0, min: 0 },
    weekNumber: { type: Number, default: 1, min: 1 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

bossVideoSchema.index({ isLive: -1, createdAt: -1 });

export const BossVideo = mongoose.model('BossVideo', bossVideoSchema);
