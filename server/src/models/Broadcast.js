import mongoose from 'mongoose';

const broadcastSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 300 },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    subtitle: { type: String, trim: true, default: '', maxlength: 400 },
    topic: { type: String, trim: true, default: 'Breaking News Debate', maxlength: 140 },
    description: { type: String, trim: true, default: '', maxlength: 2000 },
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
    scheduledStartAt: { type: Date, default: null, index: true },
    autoStart: { type: Boolean, default: true },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    duration: { type: String, default: '00:00' },
    viewers: { type: Number, default: 0, min: 0 },
    peakViewers: { type: Number, default: 0, min: 0 },
    thumbnailUrl: { type: String, default: '/assets/news_debate_studio.jpg' },
    videoUrl: {
      type: String,
      default: ''
    },
    recordingUrl: {
      type: String,
      default: ''
    },
    recordingSaved: { type: Boolean, default: false },
    castMode: {
      type: String,
      enum: ['YOUTUBE', 'MP4', 'IN_APP_LIVE'],
      default: 'YOUTUBE'
    },
    visibilityMode: {
      type: String,
      enum: ['UNLISTED_WEBSITE', 'PUBLIC', 'IN_APP_ONLY'],
      default: 'UNLISTED_WEBSITE'
    },
    chatEnabled: { type: Boolean, default: true },
    chatMessagesCount: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, default: '', maxlength: 1500 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

broadcastSchema.index({ status: 1, createdAt: -1 });
broadcastSchema.index({ status: 1, scheduledStartAt: 1 });
broadcastSchema.index({ status: 1, endedAt: -1 });

export const Broadcast = mongoose.model('Broadcast', broadcastSchema);
