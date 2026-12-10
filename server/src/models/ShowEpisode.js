import mongoose from 'mongoose';

const showEpisodeSchema = new mongoose.Schema(
  {
    showId: { type: mongoose.Schema.Types.ObjectId, ref: 'Show', required: true, index: true },
    episodeCode: { type: String, required: true, unique: true, index: true },
    episodeNumber: { type: Number, default: 1, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 250 },
    description: { type: String, trim: true, default: '', maxlength: 2000 },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    broadcastTime: { type: String, trim: true, default: '', maxlength: 160 },
    airingAt: { type: Date, default: null },
    videoUrl: { type: String, required: true, trim: true },
    thumbnailUrl: { type: String, trim: true, default: '/assets/news_debate_studio.jpg' },
    duration: { type: String, trim: true, default: '24:00' },
    isLive: { type: Boolean, default: false, index: true },
    views: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

showEpisodeSchema.index({ showId: 1, episodeNumber: -1, createdAt: -1 });

export const ShowEpisode = mongoose.model('ShowEpisode', showEpisodeSchema);
