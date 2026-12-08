import mongoose from 'mongoose';

const mediaSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true },
    objectKey: { type: String, required: true, unique: true, index: true },
    bucket: { type: String, required: true },
    url: { type: String, default: '' },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    resourceType: {
      type: String,
      enum: ['PROFILE', 'SURVEY', 'POLL', 'CATEGORY', 'BANNER', 'BRANDING', 'VIDEO', 'SOCIAL', 'DOCUMENT', 'REPORT'],
      default: 'DOCUMENT'
    },
    resourceId: { type: String, default: '' },
    visibility: {
      type: String,
      enum: ['PUBLIC', 'PRIVATE'],
      default: 'PRIVATE'
    }
  },
  { timestamps: true }
);

export const Media = mongoose.model('Media', mediaSchema);
