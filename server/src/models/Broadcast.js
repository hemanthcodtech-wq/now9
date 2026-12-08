import mongoose from 'mongoose';

const broadcastSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 300 },
    subtitle: { type: String, trim: true, default: '' },
    host: { type: String, trim: true, default: 'Now9 Prime Editor' },
    constituency: { type: String, trim: true, default: 'Global (All Constituencies)' },
    scope: { type: String, default: 'All Users (AP & Telangana)' },
    isGlobal: { type: Boolean, default: true },
    isLive: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: ['LIVE', 'RECORDED', 'SCHEDULED'],
      default: 'RECORDED',
      index: true
    },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    duration: { type: String, default: '00:00' },
    viewers: { type: Number, default: 0 },
    thumbnailUrl: { type: String, default: '/assets/news_debate_studio.jpg' },
    videoUrl: {
      type: String,
      default: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4'
    },
    castMode: {
      type: String,
      enum: ['YOUTUBE', 'MP4', 'IN_APP_LIVE'],
      default: 'MP4'
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

broadcastSchema.index({ status: 1, createdAt: -1 });

export const Broadcast = mongoose.model('Broadcast', broadcastSchema);
