import mongoose from 'mongoose';

const constituencyOptionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    teluguName: { type: String, trim: true, default: '' },
    candidate: { type: String, trim: true, default: '' },
    symbol: { type: String, trim: true, default: '🗳️' },
    color: { type: String, trim: true, default: '#F59E0B' },
    isKutami: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    displayOrder: { type: Number, default: 0 }
  },
  { _id: false }
);

const constituencySchema = new mongoose.Schema(
  {
    constituencyKey: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true
    },
    assemblyNumber: { type: Number, required: true },
    name: { type: String, required: true, trim: true },
    teluguName: { type: String, trim: true, default: '' },
    state: {
      type: String,
      required: true,
      enum: ['Andhra Pradesh', 'Telangana'],
      index: true
    },
    district: { type: String, required: true, trim: true, index: true },
    parliament: { type: String, trim: true, default: '' },
    locality: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '' },
    reservedCategory: {
      type: String,
      enum: ['GEN', 'SC', 'ST'],
      default: 'GEN'
    },
    options: {
      type: [constituencyOptionSchema],
      default: []
    },
    adminCustomized: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

constituencySchema.index({ state: 1, assemblyNumber: 1 });
constituencySchema.index({ name: 'text', district: 'text', locality: 'text', code: 'text' });

export const Constituency = mongoose.model('Constituency', constituencySchema);
