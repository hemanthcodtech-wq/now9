import mongoose from 'mongoose';
import { MODERATION_STATUS } from '../constants/roles.js';

const videoReelSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 250 },
    caption: { type: String, trim: true, default: '' },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    authorName: { type: String, trim: true, default: 'Citizen Voice' },
    authorHandle: { type: String, trim: true, default: '@citizen' },
    role: { type: String, trim: true, default: 'Citizen' },
    category: { type: String, trim: true, default: 'Public', index: true },
    topic: { type: String, trim: true, default: '💬 Public Opinion' },
    location: { type: String, trim: true, default: 'Telangana & Andhra Pradesh' },
    district: { type: String, trim: true, default: 'Hyderabad', index: true },
    state: { type: String, trim: true, default: 'Telangana' },
    duration: { type: String, default: '0:45' },
    likes: { type: Number, default: 0, min: 0 },
    views: { type: Number, default: 0, min: 0 },
    videoUrl: { type: String, required: true },
    thumbnailUrl: { type: String, default: '/assets/news_debate_studio.jpg' },
    avatarBg: { type: String, default: 'bg-gradient-to-tr from-amber-500 to-rose-500' },
    isUserUpload: { type: Boolean, default: true },
    moderationStatus: {
      type: String,
      enum: Object.values(MODERATION_STATUS),
      default: MODERATION_STATUS.APPROVED,
      index: true
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true }
  },
  { timestamps: true }
);

videoReelSchema.index({ title: 'text', caption: 'text', district: 'text' });
videoReelSchema.index({ createdAt: -1 });

export const VideoReel = mongoose.model('VideoReel', videoReelSchema);
