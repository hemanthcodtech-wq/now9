import mongoose from 'mongoose';

const bossContestantSchema = new mongoose.Schema(
  {
    contestantCode: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    teluguName: {
      type: String,
      trim: true,
      default: ''
    },
    role: {
      type: String,
      trim: true,
      default: 'Contestant'
    },
    status: {
      type: String,
      enum: ['Safe', 'Nominated', 'Danger Zone', 'Captain', 'Eliminated'],
      default: 'Nominated',
      index: true
    },
    avatar: {
      type: String,
      default: '🌟'
    },
    votes: {
      type: Number,
      default: 0,
      min: 0
    },
    isNominated: {
      type: Boolean,
      default: true,
      index: true
    },
    season: {
      type: String,
      default: '2026'
    },
    displayOrder: {
      type: Number,
      default: 0
    }
  },
  { timestamps: true }
);

export const BossContestant = mongoose.model('BossContestant', bossContestantSchema);
