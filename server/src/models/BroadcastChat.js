import mongoose from 'mongoose';

const broadcastChatSchema = new mongoose.Schema(
  {
    broadcastId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Broadcast',
      required: true,
      index: true
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    senderKey: { type: String, default: '' },
    authorName: { type: String, trim: true, required: true, maxlength: 80, default: 'Citizen' },
    authorRole: { type: String, enum: ['CITIZEN', 'ADMIN', 'HOST'], default: 'CITIZEN' },
    isAdminReply: { type: Boolean, default: false },
    message: { type: String, trim: true, required: true, maxlength: 600 },
    replyToId: { type: mongoose.Schema.Types.ObjectId, ref: 'BroadcastChat', default: null },
    replyToAuthor: { type: String, trim: true, default: '' },
    replyToSnippet: { type: String, trim: true, default: '' },
    isPinned: { type: Boolean, default: false }
  },
  { timestamps: true }
);

broadcastChatSchema.index({ broadcastId: 1, createdAt: 1 });

export const BroadcastChat = mongoose.model('BroadcastChat', broadcastChatSchema);
