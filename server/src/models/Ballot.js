import mongoose from 'mongoose';

const ballotSchema = new mongoose.Schema(
  {
    ballotCode: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    voterKey: {
      type: String,
      required: true,
      index: true
    },
    constituencyKey: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true
    },
    constituency: {
      type: String,
      default: ''
    },
    locality: {
      type: String,
      default: ''
    },
    district: {
      type: String,
      default: ''
    },
    state: {
      type: String,
      default: 'Telangana',
      index: true
    },
    partyCode: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true
    },
    partyName: {
      type: String,
      required: true
    },
    candidateName: {
      type: String,
      default: ''
    },
    answers: {
      type: Map,
      of: Number,
      default: {}
    },
    gpsVerified: {
      type: Boolean,
      default: true
    },
    auditHash: {
      type: String,
      required: true
    },
    idempotencyKey: {
      type: String,
      default: undefined
    }
  },
  { timestamps: true }
);

ballotSchema.index({ createdAt: -1 });
ballotSchema.index({ constituencyKey: 1, partyCode: 1 });
ballotSchema.index({ voterKey: 1, constituencyKey: 1 });
ballotSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

export const Ballot = mongoose.model('Ballot', ballotSchema);
