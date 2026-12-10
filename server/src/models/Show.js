import mongoose from 'mongoose';

const showSchema = new mongoose.Schema(
  {
    showCode: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    subtitle: { type: String, trim: true, default: '', maxlength: 300 },
    description: { type: String, trim: true, default: '', maxlength: 2000 },
    category: {
      type: String,
      enum: ['WATCH_ONLY', 'FAN_POLL_SHOW'],
      default: 'WATCH_ONLY',
      index: true
    },
    subCategory: { type: String, trim: true, default: 'Talk Show', maxlength: 80 },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    host: { type: String, trim: true, default: 'Now9 Anchor', maxlength: 120 },
    broadcastTime: { type: String, trim: true, default: 'Every Sat & Sun • 8:00 PM IST', maxlength: 160 },
    nextBroadcastAt: { type: Date, default: null },
    videoUrl: { type: String, trim: true, default: '' },
    thumbnailUrl: { type: String, trim: true, default: '/assets/news_debate_studio.jpg' },
    featured: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['ACTIVE', 'UPCOMING', 'COMPLETED'],
      default: 'ACTIVE',
      index: true
    },
    displayOrder: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

showSchema.index({ category: 1, status: 1, createdAt: -1 });

export const Show = mongoose.model('Show', showSchema);
