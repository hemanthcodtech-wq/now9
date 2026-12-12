import mongoose from 'mongoose';

const jobOfferSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    role: { type: String, required: true, trim: true, maxlength: 120, index: true },
    companyName: { type: String, trim: true, default: '', maxlength: 150 },
    description: { type: String, trim: true, default: '', maxlength: 5000 },
    salary: { type: String, trim: true, default: '', maxlength: 120 },
    salaryMin: { type: Number, default: 0, index: true },
    location: { type: String, required: true, trim: true, maxlength: 180, index: true },
    state: { type: String, trim: true, default: 'Telangana', maxlength: 80, index: true },
    jobType: {
      type: String,
      enum: ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'FREELANCE'],
      default: 'FULL_TIME',
      index: true
    },
    workMode: {
      type: String,
      enum: ['ON_SITE', 'REMOTE', 'HYBRID'],
      default: 'ON_SITE',
      index: true
    },
    contactPerson: { type: String, trim: true, default: '', maxlength: 120 },
    contactPhone: { type: String, trim: true, default: '', maxlength: 60 },
    contactEmail: { type: String, trim: true, default: '', maxlength: 160 },
    applyLink: { type: String, trim: true, default: '', maxlength: 1000 },
    photoUrl: { type: String, trim: true, default: '', maxlength: 1000 },
    language: { type: String, enum: ['en', 'te'], default: 'en', index: true },
    isActive: { type: Boolean, default: true, index: true },
    views: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

jobOfferSchema.index({ isActive: 1, createdAt: -1 });
jobOfferSchema.index({ isActive: 1, jobType: 1, workMode: 1, language: 1, salaryMin: -1 });

export const JobOffer = mongoose.model('JobOffer', jobOfferSchema);
