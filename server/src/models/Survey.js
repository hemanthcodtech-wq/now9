import mongoose from 'mongoose';
import { SURVEY_STATUS } from '../constants/roles.js';

const questionOptionSchema = new mongoose.Schema(
  {
    optionId: { type: String, required: true },
    text: { type: String, required: true, trim: true },
    teluguText: { type: String, trim: true, default: '' },
    symbol: { type: String, trim: true, default: '' },
    color: { type: String, trim: true, default: '#F5C754' },
    image: { type: String, default: '' },
    displayOrder: { type: Number, default: 0 }
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    questionText: { type: String, required: true, trim: true },
    teluguText: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    questionType: {
      type: String,
      enum: [
        'SINGLE_CHOICE',
        'MULTIPLE_CHOICE',
        'YES_NO',
        'RATING',
        'LIKERT',
        'SHORT_TEXT',
        'LONG_TEXT',
        'NUMBER',
        'DROPDOWN',
        'RANKING',
        'DATE',
        'IMAGE_CHOICE',
        'MATRIX'
      ],
      default: 'SINGLE_CHOICE'
    },
    options: { type: [questionOptionSchema], default: [] },
    required: { type: Boolean, default: true },
    displayOrder: { type: Number, default: 0 },
    minimumSelections: { type: Number, default: null },
    maximumSelections: { type: Number, default: null },
    minimumValue: { type: Number, default: null },
    maximumValue: { type: Number, default: null },
    validationRules: { type: mongoose.Schema.Types.Mixed, default: {} },
    conditionalLogic: { type: mongoose.Schema.Types.Mixed, default: null },
    image: { type: String, default: '' },
    isCustom: { type: Boolean, default: false },
    settings: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { _id: false }
);

const surveySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, trim: true, default: '' },
    shortDescription: { type: String, trim: true, default: '' },
    coverImage: { type: String, default: '' },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    surveyType: {
      type: String,
      enum: [
        'CONSTITUENCY_SINGLE',
        'CONSTITUENCY_MULTI',
        'PARTY_PREFERENCE',
        'GOVERNANCE_PULSE',
        'GENERAL',
        'POLITICAL',
        'COMMON_TALKS'
      ],
      default: 'CONSTITUENCY_MULTI',
      index: true
    },
    questions: { type: [questionSchema], default: [] },
    currentVersion: { type: Number, default: 1 },
    tags: { type: [String], default: [] },
    visibility: {
      type: String,
      enum: ['PUBLIC', 'PRIVATE', 'UNLISTED'],
      default: 'PUBLIC',
      index: true
    },
    targetAudience: { type: mongoose.Schema.Types.Mixed, default: {} },
    eligibilityRules: { type: mongoose.Schema.Types.Mixed, default: {} },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    allowAnonymous: { type: Boolean, default: true },
    allowMultipleResponses: { type: Boolean, default: false },
    allowPartialResponses: { type: Boolean, default: true },
    showResults: { type: Boolean, default: false },
    featured: { type: Boolean, default: false, index: true },
    estimatedTime: { type: String, default: '2 mins' },
    status: {
      type: String,
      enum: Object.values(SURVEY_STATUS),
      default: SURVEY_STATUS.DRAFT,
      index: true
    },
    decisionSummary: { type: String, trim: true, default: '', maxlength: 3000 },
    conclusionStatus: { type: String, enum: ['PENDING', 'CONCLUDED'], default: 'PENDING' },
    concludedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null, index: true }
  },
  { timestamps: true }
);

surveySchema.index({ title: 'text', description: 'text', tags: 'text' });
surveySchema.index({ status: 1, publishedAt: -1 });

export const Survey = mongoose.model('Survey', surveySchema);
