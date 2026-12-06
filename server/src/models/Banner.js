import mongoose from 'mongoose';

const bannerSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, trim: true, default: '' },
    image: { type: String, required: true },
    mobileImage: { type: String, default: '' },
    link: { type: String, default: '' },
    buttonText: { type: String, default: '' },
    placement: {
      type: String,
      enum: ['HOME_HERO', 'HOME_SECONDARY', 'SURVEY_TOP', 'POLL_TOP'],
      default: 'HOME_HERO',
      index: true
    },
    displayOrder: { type: Number, default: 0, index: true },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    active: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

export const Banner = mongoose.model('Banner', bannerSchema);
