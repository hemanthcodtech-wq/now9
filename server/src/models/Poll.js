import mongoose from 'mongoose';
import { SURVEY_STATUS } from '../constants/roles.js';

const pollOptionSchema = new mongoose.Schema(
  {
    optionId: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    teluguLabel: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    image: { type: String, default: '' },
    symbol: { type: String, default: '' },
    color: { type: String, default: '#F5C754' },
    displayOrder: { type: Number, default: 0 }
  },
  { _id: false }
);

const pollSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, trim: true, default: '' },
    coverImage: { type: String, default: '' },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    constituencyKey: { type: String, default: '', index: true },
    options: { type: [pollOptionSchema], default: [] },
    tags: { type: [String], default: [] },
    visibility: {
      type: String,
      enum: ['PUBLIC', 'PRIVATE', 'UNLISTED'],
      default: 'PUBLIC',
      index: true
    },
    allowAnonymous: { type: Boolean, default: true },
    allowMultipleSelections: { type: Boolean, default: false },
    resultVisibility: {
      type: String,
      enum: ['PUBLIC', 'AFTER_VOTE', 'ADMIN_ONLY'],
      default: 'PUBLIC'
    },
    featured: { type: Boolean, default: false, index: true },
    trendingScore: { type: Number, default: 0, index: true },
    totalVotes: { type: Number, default: 0, index: true },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null, index: true },
    status: {
      type: String,
      enum: Object.values(SURVEY_STATUS),
      default: SURVEY_STATUS.DRAFT,
      index: true
    },
    publishedAt: { type: Date, default: null, index: true }
  },
  { timestamps: true }
);

pollSchema.index({ title: 'text', description: 'text', tags: 'text' });
pollSchema.index({ status: 1, publishedAt: -1 });

export const Poll = mongoose.model('Poll', pollSchema);
