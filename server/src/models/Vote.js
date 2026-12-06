import mongoose from 'mongoose';

const voteSchema = new mongoose.Schema(
  {
    pollId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Poll',
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    anonymousIdentifier: {
      type: String,
      default: ''
    },
    voterKey: {
      type: String,
      required: true,
      index: true
    },
    selectedOptionIds: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one option must be selected'
      }
    }
  },
  { timestamps: true }
);

voteSchema.index({ pollId: 1, voterKey: 1 }, { unique: true });
voteSchema.index({ createdAt: -1 });

export const Vote = mongoose.model('Vote', voteSchema);
