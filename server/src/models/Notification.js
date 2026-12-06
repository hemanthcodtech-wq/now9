import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    isBroadcast: { type: Boolean, default: false, index: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    notificationType: {
      type: String,
      enum: [
        'REGISTRATION',
        'EMAIL_VERIFICATION',
        'PASSWORD_RESET',
        'SURVEY_PUBLISHED',
        'SURVEY_SUBMITTED',
        'POLL_PUBLISHED',
        'POLL_VOTED',
        'ANNOUNCEMENT',
        'ACCOUNT_STATUS',
        'SECURITY_ALERT',
        'LIVE_BROADCAST'
      ],
      default: 'ANNOUNCEMENT'
    },
    resourceType: { type: String, default: '' },
    resourceId: { type: String, default: '' },
    read: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null }
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
