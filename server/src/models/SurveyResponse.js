import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    selectedOptionIds: { type: [String], default: [] },
    textAnswer: { type: String, default: '' },
    numericAnswer: { type: Number, default: null },
    ratingAnswer: { type: Number, default: null },
    rankingAnswer: { type: [String], default: [] }
  },
  { _id: false }
);

const surveyResponseSchema = new mongoose.Schema(
  {
    surveyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Survey',
      required: true,
      index: true
    },
    surveyVersion: {
      type: Number,
      required: true,
      default: 1
    },
    respondentId: {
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
    idempotencyKey: {
      type: String,
      default: undefined
    },
    selectedParty: {
      id: { type: String, default: '' },
      name: { type: String, default: '' },
      code: { type: String, default: '' }
    },
    constituencyKey: {
      type: String,
      default: '',
      index: true
    },
    location: {
      locality: { type: String, default: '' },
      assembly: { type: String, default: '' },
      district: { type: String, default: '' },
      state: { type: String, default: '' }
    },
    answers: {
      type: [answerSchema],
      default: []
    },
    responseStatus: {
      type: String,
      enum: ['IN_PROGRESS', 'SUBMITTED'],
      default: 'IN_PROGRESS',
      index: true
    },
    startedAt: {
      type: Date,
      default: Date.now
    },
    submittedAt: {
      type: Date,
      default: null,
      index: true
    },
    completionDuration: {
      type: Number,
      default: 0
    },
    consentReference: {
      type: String,
      default: ''
    }
  },
  { timestamps: true }
);

surveyResponseSchema.index({ surveyId: 1, voterKey: 1, responseStatus: 1 });
surveyResponseSchema.index(
  { surveyId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);
surveyResponseSchema.index({ createdAt: -1 });

export const SurveyResponse = mongoose.model('SurveyResponse', surveyResponseSchema);
