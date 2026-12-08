import { z } from 'zod';

export const registerSchema = {
  body: z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().toLowerCase(),
    mobileNumber: z.string().trim().regex(/^[0-9]{10,15}$/).optional(),
    password: z.string().min(8).max(128)
  })
};

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1)
  })
};

export const otpSendSchema = {
  body: z.object({
    mobileNumber: z.string().trim().regex(/^[0-9]{10,15}$/, 'Valid 10-digit mobile number required')
  })
};

export const otpVerifySchema = {
  body: z.object({
    mobileNumber: z.string().trim().regex(/^[0-9]{10,15}$/),
    otp: z.string().trim().regex(/^[0-9]{4,6}$/),
    fullName: z.string().trim().max(120).optional(),
    location: z.record(z.any()).optional()
  })
};

export const refreshSchema = {
  body: z.object({
    refreshToken: z.string().min(10).optional()
  }).optional()
};

export const verifyEmailSchema = {
  body: z.object({
    token: z.string().min(10)
  })
};

export const resendVerificationSchema = {
  body: z.object({
    email: z.string().trim().email().toLowerCase()
  })
};

export const forgotPasswordSchema = {
  body: z.object({
    email: z.string().trim().email().toLowerCase()
  })
};

export const resetPasswordSchema = {
  body: z.object({
    token: z.string().min(10),
    newPassword: z.string().min(8).max(128)
  })
};

export const updateProfileSchema = {
  body: z.object({
    fullName: z.string().trim().min(2).max(120).optional(),
    mobileNumber: z.string().trim().regex(/^[0-9]{10,15}$/).optional(),
    optionalDemographics: z
      .object({
        ageGroup: z.string().trim().max(30).optional(),
        gender: z.string().trim().max(30).optional(),
        state: z.string().trim().max(80).optional(),
        district: z.string().trim().max(80).optional(),
        city: z.string().trim().max(80).optional(),
        occupation: z.string().trim().max(80).optional(),
        constituency: z.string().trim().max(120).optional(),
        consentGiven: z.boolean().optional()
      })
      .optional()
  })
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8).max(128)
  })
};

export const updatePreferencesSchema = {
  body: z.object({
    language: z.enum(['en', 'te']).optional(),
    emailNotifications: z.boolean().optional(),
    inAppNotifications: z.boolean().optional()
  })
};

export const googleAuthSchema = {
  body: z.object({
    credential: z.string().min(10).optional(),
    accessToken: z.string().min(10).optional()
  }).refine((val) => Boolean(val.credential || val.accessToken), {
    message: 'Google credential or accessToken is required'
  })
};
