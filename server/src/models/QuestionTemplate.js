import mongoose from 'mongoose';

const templateOptionSchema = new mongoose.Schema(
  {
    optionId: { type: String, required: true },
    text: { type: String, required: true, trim: true },
    teluguText: { type: String, trim: true, default: '' },
    symbol: { type: String, trim: true, default: '' },
    color: { type: String, trim: true, default: '#F5C754' },
    displayOrder: { type: Number, default: 0 }
  },
  { _id: false }
);

const questionTemplateSchema = new mongoose.Schema(
  {
    questionText: { type: String, required: true, trim: true, maxlength: 500 },
    teluguText: { type: String, trim: true, default: '' },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    category: { type: String, trim: true, default: 'Constituency', index: true },
    questionType: {
      type: String,
      enum: ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'YES_NO', 'RATING', 'LIKERT', 'SHORT_TEXT', 'DROPDOWN'],
      default: 'SINGLE_CHOICE'
    },
    options: { type: [templateOptionSchema], default: [] },
    isPartyOptionQuestion: { type: Boolean, default: false },
    tags: { type: [String], default: [] },
    usageCount: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

questionTemplateSchema.index({ createdAt: -1 });
questionTemplateSchema.index({ questionText: 'text', category: 'text', tags: 'text' });

export const QuestionTemplate = mongoose.model('QuestionTemplate', questionTemplateSchema);
