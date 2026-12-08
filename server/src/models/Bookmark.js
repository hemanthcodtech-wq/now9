import mongoose from 'mongoose';

const bookmarkSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: undefined, index: true },
    ownerKey: { type: String, trim: true, default: undefined },
    resourceType: {
      type: String,
      enum: ['SURVEY', 'POLL', 'VIDEO', 'NEWS', 'SOCIAL_POST'],
      required: true
    },
    resourceId: { type: String, required: true }
  },
  { timestamps: true }
);

bookmarkSchema.index(
  { userId: 1, resourceType: 1, resourceId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } }
);
bookmarkSchema.index(
  { ownerKey: 1, resourceType: 1, resourceId: 1 },
  { unique: true, partialFilterExpression: { ownerKey: { $type: 'string' } } }
);

export const Bookmark = mongoose.model('Bookmark', bookmarkSchema);
