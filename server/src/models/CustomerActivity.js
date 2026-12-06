import mongoose from 'mongoose';

const customerActivitySchema = new mongoose.Schema(
  {
    activityCode: { type: String, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    type: {
      type: String,
      enum: ['vote', 'survey', 'boss-house', 'live', 'news', 'location', 'login', 'community', 'general'],
      default: 'general',
      index: true
    },
    title: { type: String, required: true, trim: true },
    detail: { type: String, default: '' },
    location: { type: String, default: 'Citizen App' },
    icon: { type: String, default: '⚡' },
    badgeColor: { type: String, default: 'amber' },
    badgeText: { type: String, default: 'Activity' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);

customerActivitySchema.index({ createdAt: -1 });

export const CustomerActivity = mongoose.model('CustomerActivity', customerActivitySchema);
