import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema(
  {
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    reporterKey: { type: String, default: '' },
    resourceType: {
      type: String,
      enum: ['SURVEY', 'POLL', 'VIDEO', 'COMMENT', 'NEWS', 'SOCIAL_POST'],
      required: true,
      index: true
    },
    resourceId: { type: String, required: true, index: true },
    reason: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, default: '', maxlength: 1000 },
    status: {
      type: String,
      enum: ['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'],
      default: 'OPEN',
      index: true
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolution: { type: String, default: '' },
    resolvedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

export const Report = mongoose.model('Report', reportSchema);
