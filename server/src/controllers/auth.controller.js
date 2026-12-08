import { env } from '../config/env.js';
import { isMailConfigured } from '../config/mail.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import * as authService from '../services/auth.service.js';

function setRefreshCookie(res, refreshToken) {
  res.cookie('now9_refresh_token', refreshToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api'
  });
}

function clearRefreshCookie(res) {
  res.clearCookie('now9_refresh_token', {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api'
  });
}

export const register = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.registerUser(req.body, req);
  setRefreshCookie(res, refreshToken);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account registered successfully',
    data: { user, accessToken, refreshToken }
  });
});

export const login = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.loginWithPassword(req.body, req);
  setRefreshCookie(res, refreshToken);
  return sendSuccess(res, {
    message: 'Logged in successfully',
    data: { user, accessToken, refreshToken }
  });
});

export const adminLogin = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.loginWithPassword(req.body, req, {
    requireAdmin: true
  });
  setRefreshCookie(res, refreshToken);
  return sendSuccess(res, {
    message: 'Admin authenticated successfully',
    data: { user, accessToken, refreshToken }
  });
});

export const sendOtp = asyncHandler(async (req, res) => {
  const result = await authService.sendMobileOtp(req.body);
  return sendSuccess(res, {
    message: 'OTP dispatched successfully',
    data: result
  });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.verifyMobileOtp(req.body, req);
  setRefreshCookie(res, refreshToken);
  return sendSuccess(res, {
    message: 'OTP verified successfully',
    data: { user, accessToken, refreshToken }
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const rawToken = req.body?.refreshToken || req.cookies?.now9_refresh_token;
  const { user, accessToken, refreshToken } = await authService.rotateRefreshToken(rawToken, req);
  setRefreshCookie(res, refreshToken);
  return sendSuccess(res, {
    message: 'Session refreshed',
    data: { user, accessToken, refreshToken }
  });
});

export const logout = asyncHandler(async (req, res) => {
  const rawToken = req.body?.refreshToken || req.cookies?.now9_refresh_token;
  await authService.logoutSession(rawToken);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Logged out successfully' });
});

export const logoutAll = asyncHandler(async (req, res) => {
  await authService.logoutAllSessions(req.user._id);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Logged out from all devices' });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const user = await authService.verifyUserEmail(req.body.token);
  return sendSuccess(res, { message: 'Email verified successfully', data: { user } });
});

export const resendVerification = asyncHandler(async (req, res) => {
  await authService.resendEmailVerification(req.body.email);
  return sendSuccess(res, { message: 'If an unverified account exists, a verification email has been sent' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  await authService.requestPasswordReset(req.body.email);
  return sendSuccess(res, { message: 'If an account exists for this email, a reset link has been sent' });
});

export const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetUserPassword(req.body, req);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Password reset successfully' });
});

export const getAuthConfig = asyncHandler(async (_req, res) => {
  return sendSuccess(res, {
    data: {
      googleEnabled: Boolean(env.GOOGLE_CLIENT_ID),
      googleClientId: env.GOOGLE_CLIENT_ID || '',
      smtpConfigured: isMailConfigured()
    }
  });
});

export const googleAuth = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken, isNewUser } = await authService.loginOrRegisterWithGoogle(req.body, req);
  setRefreshCookie(res, refreshToken);
  return sendSuccess(res, {
    statusCode: isNewUser ? 201 : 200,
    message: isNewUser ? 'Google account registered successfully' : 'Signed in with Google',
    data: { user, accessToken, refreshToken, isNewUser }
  });
});

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Current user fetched',
    data: { user: req.user }
  });
});
