import mongoose from 'mongoose';

const pollOptionSchema = new mongoose.Schema(
  {
    optionId: { type: String, required: true },
    label: { type: String, required: true, trim: true, maxlength: 180 },
    symbol: { type: String, trim: true, default: '🗳️' },
    color: { type: String, trim: true, default: '#F5C754' },
    votes: { type: Number, default: 0, min: 0 }
  },
  { _id: false }
);

const showEpisodePollSchema = new mongoose.Schema(
  {
    showId: { type: mongoose.Schema.Types.ObjectId, ref: 'Show', required: true, index: true },
    episodeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ShowEpisode', default: null, index: true },
    question: { type: String, required: true, trim: true, maxlength: 350 },
    language: { type: String, enum: ['en', 'te'], default: 'en' },
    options: { type: [pollOptionSchema], default: [] },
    isOpen: { type: Boolean, default: true, index: true },
    totalVotes: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

showEpisodePollSchema.index({ showId: 1, createdAt: -1 });

const showEpisodePollVoteSchema = new mongoose.Schema(
  {
    pollId: { type: mongoose.Schema.Types.ObjectId, ref: 'ShowEpisodePoll', required: true, index: true },
    showId: { type: mongoose.Schema.Types.ObjectId, ref: 'Show', required: true, index: true },
    episodeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ShowEpisode', default: null },
    optionId: { type: String, required: true },
    voterKey: { type: String, required: true }
  },
  { timestamps: true }
);

showEpisodePollVoteSchema.index({ pollId: 1, voterKey: 1 }, { unique: true });

export const ShowEpisodePoll = mongoose.model('ShowEpisodePoll', showEpisodePollSchema);
export const ShowEpisodePollVote = mongoose.model('ShowEpisodePollVote', showEpisodePollVoteSchema);
