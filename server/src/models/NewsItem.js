import mongoose from 'mongoose';

const newsItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 300 },
    summary: { type: String, trim: true, default: '' },
    content: { type: String, trim: true, default: '' },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    tag: { type: String, trim: true, default: 'News' },
    tagColor: { type: String, default: 'bg-amber-500/20 text-amber-300 border-amber-400/30' },
    category: { type: String, trim: true, default: 'Telangana', index: true },
    district: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: 'Telangana', index: true },
    source: { type: String, trim: true, default: 'NowNine Live Wire' },
    thumbnailUrl: { type: String, default: '/assets/news_debate_studio.jpg' },
    isBreaking: { type: Boolean, default: false, index: true },
    weight: { type: Number, default: 60 },
    views: { type: Number, default: 0 },
    isLive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

newsItemSchema.index({ title: 'text', summary: 'text', category: 'text' });
newsItemSchema.index({ createdAt: -1 });

export const NewsItem = mongoose.model('NewsItem', newsItemSchema);
