import mongoose from 'mongoose';

const bossVoteSchema = new mongoose.Schema(
  {
    contestantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BossContestant',
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    voterKey: {
      type: String,
      required: true,
      index: true
    },
    voteDay: {
      type: String,
      required: true
    }
  },
  { timestamps: true }
);

bossVoteSchema.index({ voterKey: 1, voteDay: 1 }, { unique: true });

export const BossVote = mongoose.model('BossVote', bossVoteSchema);
