import mongoose from 'mongoose';

const surveyVersionSchema = new mongoose.Schema(
  {
    surveyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Survey',
      required: true,
      index: true
    },
    version: {
      type: Number,
      required: true
    },
    questionSnapshot: {
      type: [mongoose.Schema.Types.Mixed],
      required: true
    },
    settingsSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    publishedAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

surveyVersionSchema.index({ surveyId: 1, version: 1 }, { unique: true });

export const SurveyVersion = mongoose.model('SurveyVersion', surveyVersionSchema);
