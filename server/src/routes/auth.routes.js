import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  otpSendSchema,
  otpVerifySchema,
  refreshSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema
} from '../validators/auth.validator.js';

const router = Router();

router.post('/register', authRateLimiter, validateRequest(registerSchema), authController.register);
router.post('/login', authRateLimiter, validateRequest(loginSchema), authController.login);
router.post('/google', authRateLimiter, validateRequest(googleAuthSchema), authController.googleAuth);
router.get('/config', authController.getAuthConfig);
router.post('/admin/login', authRateLimiter, validateRequest(loginSchema), authController.adminLogin);
router.post('/otp/send', authRateLimiter, validateRequest(otpSendSchema), authController.sendOtp);
router.post('/otp/verify', authRateLimiter, validateRequest(otpVerifySchema), authController.verifyOtp);
router.post('/refresh', authRateLimiter, validateRequest(refreshSchema), authController.refresh);
router.post('/logout', authController.logout);
router.post('/logout-all', authenticate, authController.logoutAll);
router.post('/verify-email', validateRequest(verifyEmailSchema), authController.verifyEmail);
router.post('/resend-verification', authRateLimiter, validateRequest(resendVerificationSchema), authController.resendVerification);
router.post('/forgot-password', authRateLimiter, validateRequest(forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', authRateLimiter, validateRequest(resetPasswordSchema), authController.resetPassword);
router.get('/me', authenticate, authController.getMe);

export default router;
