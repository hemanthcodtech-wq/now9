import mongoose from 'mongoose';

const bossTaskSchema = new mongoose.Schema(
  {
    taskCode: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    teluguTitle: { type: String, trim: true, default: '' },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    description: { type: String, trim: true, default: '', maxlength: 2000 },
    taskType: {
      type: String,
      enum: ['CAPTAINCY', 'LUXURY_BUDGET', 'NOMINATION', 'IMMUNITY', 'FINALE', 'DAILY'],
      default: 'CAPTAINCY'
    },
    weekNumber: { type: Number, default: 1, min: 1 },
    pointsReward: { type: Number, default: 25, min: 0 },
    grantsImmunity: { type: Boolean, default: false },
    grantsCaptaincy: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['OPEN', 'ACTIVE', 'COMPLETED'],
      default: 'ACTIVE',
      index: true
    },
    participantCodes: { type: [String], default: [] },
    winnerContestantCode: { type: String, trim: true, default: '' },
    winnerName: { type: String, trim: true, default: '' },
    videoUrl: { type: String, trim: true, default: '' },
    completedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

bossTaskSchema.index({ weekNumber: -1, createdAt: -1 });

export const BossTask = mongoose.model('BossTask', bossTaskSchema);
