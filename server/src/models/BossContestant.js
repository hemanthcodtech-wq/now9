import mongoose from 'mongoose';

const bossContestantSchema = new mongoose.Schema(
  {
    contestantCode: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    showId: {
      type: String,
      trim: true,
      default: '',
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
      enum: ['Safe', 'Nominated', 'Danger Zone', 'Captain', 'Eliminated', 'Winner'],
      default: 'Nominated',
      index: true
    },
    avatar: {
      type: String,
      default: '🌟'
    },
    imageUrl: {
      type: String,
      trim: true,
      default: ''
    },
    bio: {
      type: String,
      trim: true,
      default: ''
    },
    votes: {
      type: Number,
      default: 0,
      min: 0
    },
    taskScore: {
      type: Number,
      default: 0,
      min: 0
    },
    tasksWon: {
      type: Number,
      default: 0,
      min: 0
    },
    isNominated: {
      type: Boolean,
      default: true,
      index: true
    },
    eliminatedWeek: {
      type: Number,
      default: null
    },
    eliminatedAt: {
      type: Date,
      default: null
    },
    isWinner: {
      type: Boolean,
      default: false,
      index: true
    },
    winnerTitle: {
      type: String,
      trim: true,
      default: ''
    },
    crownedAt: {
      type: Date,
      default: null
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
