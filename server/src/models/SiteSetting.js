import mongoose from 'mongoose';

const siteSettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    siteName: { type: String, default: 'NOW 9' },
    logo: { type: String, default: '/now9_icon.png' },
    favicon: { type: String, default: '/now9_icon.png' },
    resultsEmbargoActive: { type: Boolean, default: true },
    contactInformation: {
      email: { type: String, default: 'contact@now9.in' },
      phone: { type: String, default: '' },
      address: { type: String, default: 'Hyderabad, Telangana, India' }
    },
    socialLinks: {
      twitter: { type: String, default: '' },
      instagram: { type: String, default: '' },
      youtube: { type: String, default: '' },
      facebook: { type: String, default: '' }
    },
    SEOSettings: {
      metaTitle: { type: String, default: 'Now 9 | Modern Survey & Public Opinion Platform' },
      metaDescription: {
        type: String,
        default: 'Now 9 is a trusted, modern survey and public opinion platform.'
      }
    },
    featureFlags: {
      anonymousVoting: { type: Boolean, default: true },
      commonTalksUploads: { type: Boolean, default: true },
      liveBroadcasts: { type: Boolean, default: true },
      bossOfHouse: { type: Boolean, default: true }
    },
    registrationSettings: {
      allowPublicRegistration: { type: Boolean, default: true },
      requireEmailVerification: { type: Boolean, default: false }
    },
    maintenanceSettings: {
      enabled: { type: Boolean, default: false },
      message: { type: String, default: '' }
    },
    aboutContent: { type: String, default: '' },
    privacyPolicy: { type: String, default: '' },
    termsOfService: { type: String, default: '' },
    faqs: {
      type: [{ question: String, answer: String }],
      default: []
    },
    announcements: {
      type: [{ id: String, title: String, message: String, active: Boolean, createdAt: Date }],
      default: []
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

export const SiteSetting = mongoose.model('SiteSetting', siteSettingSchema);
