import mongoose from 'mongoose';
import { MODERATION_STATUS } from '../constants/roles.js';

export const SOCIAL_POST_TYPES = {
  POST: 'POST',
  REEL: 'REEL',
  SHORT: 'SHORT',
  STATUS: 'STATUS',
  LIVE: 'LIVE'
};

const socialPostSchema = new mongoose.Schema(
  {
    postType: {
      type: String,
      enum: Object.values(SOCIAL_POST_TYPES),
      required: true,
      default: SOCIAL_POST_TYPES.POST,
      index: true
    },
    title: { type: String, trim: true, default: '', maxlength: 250 },
    caption: { type: String, trim: true, default: '', maxlength: 2200 },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    authorKey: { type: String, trim: true, default: '', index: true },
    authorName: { type: String, trim: true, required: true, maxlength: 100 },
    authorHandle: { type: String, trim: true, lowercase: true, required: true, maxlength: 80, index: true },
    authorAvatar: { type: String, default: '' },
    authorRole: { type: String, trim: true, default: 'Citizen' },
    isVerified: { type: Boolean, default: false },
    category: { type: String, trim: true, default: 'Public', index: true },
    hashtags: { type: [String], default: [], index: true },
    location: { type: String, trim: true, default: 'Telangana & Andhra Pradesh' },
    district: { type: String, trim: true, default: 'Hyderabad', index: true },

    // Media payloads (Photo carousels, Reels/Shorts video, Status gradient/text)
    mediaUrls: { type: [String], default: [] },
    videoUrl: { type: String, default: '' },
    thumbnailUrl: { type: String, default: '' },
    duration: { type: String, default: '' },
    aspectRatio: { type: String, enum: ['1:1', '4:5', '9:16', '16:9'], default: '4:5' },
    audioTrack: { type: String, trim: true, default: 'Original Audio • Common Talks' },

    // 24h Status / Story metadata
    statusBg: { type: String, default: 'from-amber-500 via-rose-500 to-purple-600' },
    statusText: { type: String, trim: true, default: '', maxlength: 500 },
    expiresAt: { type: Date, default: null, index: true },

    // Citizen Live Stream metadata
    isLive: { type: Boolean, default: false, index: true },
    liveRoomId: { type: String, trim: true, default: '', index: true },
    castMode: { type: String, enum: ['IN_APP_LIVE', 'YOUTUBE', 'NONE'], default: 'NONE' },
    liveViewersCount: { type: Number, default: 0, min: 0 },
    endedAt: { type: Date, default: null },

    // Pre-aggregated engagement counters (updated atomically via $inc)
    likesCount: { type: Number, default: 0, min: 0 },
    commentsCount: { type: Number, default: 0, min: 0 },
    sharesCount: { type: Number, default: 0, min: 0 },
    savesCount: { type: Number, default: 0, min: 0 },
    viewsCount: { type: Number, default: 0, min: 0 },

    moderationStatus: {
      type: String,
      enum: Object.values(MODERATION_STATUS),
      default: MODERATION_STATUS.APPROVED,
      index: true
    }
  },
  { timestamps: true }
);

// Compound indexes for high-throughput indexed feed queries & cursor pagination
socialPostSchema.index({ moderationStatus: 1, postType: 1, createdAt: -1 });
socialPostSchema.index({ moderationStatus: 1, category: 1, createdAt: -1 });
socialPostSchema.index({ authorHandle: 1, moderationStatus: 1, createdAt: -1 });
socialPostSchema.index({ postType: 1, isLive: 1, createdAt: -1 });
socialPostSchema.index({ postType: 1, expiresAt: -1, createdAt: -1 });
socialPostSchema.index({ title: 'text', caption: 'text', authorName: 'text', hashtags: 'text', district: 'text' });

export const SocialPost = mongoose.model('SocialPost', socialPostSchema);
