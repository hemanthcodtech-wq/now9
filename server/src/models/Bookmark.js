import mongoose from 'mongoose';

const bookmarkSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resourceType: {
      type: String,
      enum: ['SURVEY', 'POLL', 'VIDEO', 'NEWS'],
      required: true
    },
    resourceId: { type: String, required: true }
  },
  { timestamps: true }
);

bookmarkSchema.index({ userId: 1, resourceType: 1, resourceId: 1 }, { unique: true });

export const Bookmark = mongoose.model('Bookmark', bookmarkSchema);
