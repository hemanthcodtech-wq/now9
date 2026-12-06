import mongoose from 'mongoose';
import { ROLES, ACCOUNT_STATUS } from '../constants/roles.js';

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
      unique: true,
      index: true
    },
    mobileNumber: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
      index: true
    },
    passwordHash: {
      type: String,
      select: false
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.USER,
      index: true
    },
    permissions: {
      type: [String],
      default: []
    },
    profileImage: {
      type: String,
      default: ''
    },
    emailVerified: {
      type: Boolean,
      default: false
    },
    mobileVerified: {
      type: Boolean,
      default: false
    },
    accountStatus: {
      type: String,
      enum: Object.values(ACCOUNT_STATUS),
      default: ACCOUNT_STATUS.ACTIVE,
      index: true
    },
    optionalDemographics: {
      ageGroup: { type: String, trim: true, default: '' },
      gender: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      district: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      occupation: { type: String, trim: true, default: '' },
      constituency: { type: String, trim: true, default: '' },
      consentGiven: { type: Boolean, default: false }
    },
    preferences: {
      language: { type: String, default: 'te' },
      emailNotifications: { type: Boolean, default: true },
      inAppNotifications: { type: Boolean, default: true }
    },
    authProvider: {
      type: String,
      enum: ['local', 'otp', 'google'],
      default: 'local'
    },
    lastLoginAt: {
      type: Date,
      default: null
    },
    passwordChangedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

userSchema.index({ createdAt: -1 });
userSchema.index({ fullName: 'text', email: 'text' });

export const User = mongoose.model('User', userSchema);
