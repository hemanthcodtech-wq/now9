import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { VerificationToken } from '../models/VerificationToken.js';
import { Notification } from '../models/Notification.js';
import { ACCOUNT_STATUS, ROLES } from '../constants/roles.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError
} from '../utils/ApiError.js';
import { generateNumericOtp, generateSecureToken, sha256 } from '../utils/crypto.js';
import { sendEmail } from './mail.service.js';
import { buildPasswordResetEmail, buildVerificationEmail } from '../templates/emailTemplates.js';
import { recordAuditLog } from './audit.service.js';

function parseDurationMs(durationStr, fallbackMs = 7 * 24 * 60 * 60 * 1000) {
  const match = /^(\d+)([smhd])$/.exec(String(durationStr || '').trim());
  if (!match) return fallbackMs;
  const val = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1000, m: 60 * 1000, h: 3600 * 1000, d: 86400 * 1000 };
  return val * multipliers[unit];
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRE }
  );
}

export function signRefreshToken(user, tokenFamily) {
  return jwt.sign(
    {
      sub: String(user._id),
      family: tokenFamily,
      jti: uuidv4()
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRE }
  );
}

export async function issueSessionTokens(user, req, existingFamily = null) {
  const tokenFamily = existingFamily || uuidv4();
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user, tokenFamily);
  const refreshExpiresMs = parseDurationMs(env.JWT_REFRESH_EXPIRE);

  await RefreshToken.create({
    userId: user._id,
    tokenHash: sha256(refreshToken),
    tokenFamily,
    expiresAt: new Date(Date.now() + refreshExpiresMs),
    userAgent: req?.headers?.['user-agent'] || '',
    ipAddress: req?.ip || ''
  });

  return { accessToken, refreshToken };
}

export async function registerUser({ fullName, email, mobileNumber, password }, req) {
  const existingEmail = await User.findOne({ email });
  if (existingEmail) {
    throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
  }
  if (mobileNumber) {
    const existingMobile = await User.findOne({ mobileNumber });
    if (existingMobile) {
      throw new ConflictError('An account with this mobile number already exists', 'MOBILE_EXISTS');
    }
  }

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
  const user = await User.create({
    fullName,
    email,
    mobileNumber: mobileNumber || undefined,
    passwordHash,
    role: ROLES.USER,
    accountStatus: ACCOUNT_STATUS.ACTIVE,
    authProvider: 'local',
    lastLoginAt: new Date()
  });

  const rawVerifyToken = generateSecureToken(32);
  await VerificationToken.create({
    userId: user._id,
    identifier: email,
    purpose: 'EMAIL_VERIFICATION',
    tokenHash: sha256(rawVerifyToken),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
  });

  const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${rawVerifyToken}`;
  const mailContent = buildVerificationEmail({ fullName: user.fullName, verifyUrl });
  sendEmail({ to: email, ...mailContent }).catch(() => {});

  Notification.create({
    userId: user._id,
    title: 'Welcome to NOW 9',
    message: 'Your citizen account has been created. Participate in surveys and live polls.',
    notificationType: 'REGISTRATION'
  }).catch(() => {});

  const tokens = await issueSessionTokens(user, req);
  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'USER_REGISTERED',
    resourceType: 'USER',
    resourceId: user._id,
    req
  });

  return { user, ...tokens };
}

export async function loginWithPassword({ email, password }, req, { requireAdmin = false } = {}) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !user.passwordHash) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ForbiddenError(`Account is ${user.accountStatus.toLowerCase()}`, 'ACCOUNT_INACTIVE');
  }

  if (requireAdmin && user.role !== ROLES.ADMIN && user.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Administrator privileges required', 'ADMIN_ACCESS_REQUIRED');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await issueSessionTokens(user, req);
  const safeUser = user.toJSON();

  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: requireAdmin ? 'ADMIN_LOGIN' : 'USER_LOGIN',
    resourceType: 'AUTH',
    resourceId: user._id,
    req
  });

  return { user: safeUser, ...tokens };
}

export async function sendMobileOtp({ mobileNumber }) {
  const otp = generateNumericOtp(4);
  await VerificationToken.updateMany(
    { identifier: mobileNumber, purpose: 'MOBILE_OTP', consumedAt: null },
    { $set: { consumedAt: new Date() } }
  );

  await VerificationToken.create({
    identifier: mobileNumber,
    purpose: 'MOBILE_OTP',
    tokenHash: sha256(otp),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000)
  });

  const payload = {
    mobileNumber,
    expiresInSeconds: 600
  };
  if (env.NODE_ENV === 'development') {
    payload.devOtp = otp;
  }
  return payload;
}

export async function verifyMobileOtp({ mobileNumber, otp, fullName }, req) {
  const record = await VerificationToken.findOne({
    identifier: mobileNumber,
    purpose: 'MOBILE_OTP',
    consumedAt: null,
    expiresAt: { $gt: new Date() }
  }).sort({ createdAt: -1 });

  if (!record) {
    throw new UnauthorizedError('OTP expired or invalid', 'OTP_INVALID');
  }

  if (record.attempts >= 5) {
    throw new UnauthorizedError('Maximum OTP verification attempts exceeded', 'OTP_LOCKED');
  }

  if (record.tokenHash !== sha256(otp)) {
    record.attempts += 1;
    await record.save();
    throw new UnauthorizedError('Incorrect OTP code', 'OTP_INCORRECT');
  }

  record.consumedAt = new Date();
  await record.save();

  let user = await User.findOne({ mobileNumber });
  if (!user) {
    user = await User.create({
      fullName: fullName || `Citizen ${mobileNumber.slice(-4)}`,
      mobileNumber,
      mobileVerified: true,
      role: ROLES.USER,
      accountStatus: ACCOUNT_STATUS.ACTIVE,
      authProvider: 'otp',
      lastLoginAt: new Date()
    });
  } else {
    if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
      throw new ForbiddenError(`Account is ${user.accountStatus.toLowerCase()}`, 'ACCOUNT_INACTIVE');
    }
    user.mobileVerified = true;
    user.lastLoginAt = new Date();
    await user.save();
  }

  const tokens = await issueSessionTokens(user, req);
  return { user, ...tokens };
}

export async function rotateRefreshToken(rawRefreshToken, req) {
  if (!rawRefreshToken) {
    throw new UnauthorizedError('Refresh token required', 'REFRESH_TOKEN_MISSING');
  }

  let decoded;
  try {
    decoded = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET);
  } catch {
    throw new UnauthorizedError('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = sha256(rawRefreshToken);
  const existing = await RefreshToken.findOne({ tokenHash });

  if (!existing) {
    // Possible token reuse outside DB window; revoke family for safety
    if (decoded.family) {
      await RefreshToken.updateMany(
        { tokenFamily: decoded.family, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }
    throw new UnauthorizedError('Refresh token not recognized', 'REFRESH_TOKEN_INVALID');
  }

  if (existing.revokedAt) {
    // Refresh token reuse detected -> revoke entire token family!
    await RefreshToken.updateMany(
      { tokenFamily: existing.tokenFamily, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw new UnauthorizedError('Refresh token reuse detected. Please log in again.', 'TOKEN_REUSE_DETECTED');
  }

  if (existing.expiresAt < new Date()) {
    throw new UnauthorizedError('Refresh token expired', 'REFRESH_TOKEN_EXPIRED');
  }

  const user = await User.findById(existing.userId);
  if (!user || user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new UnauthorizedError('Account is inactive or missing', 'ACCOUNT_INACTIVE');
  }

  const nextTokens = await issueSessionTokens(user, req, existing.tokenFamily);
  existing.revokedAt = new Date();
  existing.replacedBy = sha256(nextTokens.refreshToken);
  await existing.save();

  return { user, ...nextTokens };
}

export async function logoutSession(rawRefreshToken) {
  if (!rawRefreshToken) return;
  await RefreshToken.updateOne(
    { tokenHash: sha256(rawRefreshToken), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function logoutAllSessions(userId) {
  await Promise.all([
    RefreshToken.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } }),
    User.updateOne({ _id: userId }, { $set: { passwordChangedAt: new Date() } })
  ]);
}

export async function verifyUserEmail(rawToken) {
  const tokenHash = sha256(rawToken);
  const record = await VerificationToken.findOne({
    tokenHash,
    purpose: 'EMAIL_VERIFICATION',
    consumedAt: null,
    expiresAt: { $gt: new Date() }
  });

  if (!record) {
    throw new BadRequestError('Verification link is invalid or expired', [], 'INVALID_VERIFICATION_TOKEN');
  }

  record.consumedAt = new Date();
  await record.save();

  const user = await User.findByIdAndUpdate(
    record.userId,
    { $set: { emailVerified: true } },
    { new: true }
  );
  return user;
}

export async function resendEmailVerification(email) {
  const user = await User.findOne({ email });
  if (!user || user.emailVerified) {
    // Prevent account enumeration
    return;
  }

  const rawVerifyToken = generateSecureToken(32);
  await VerificationToken.create({
    userId: user._id,
    identifier: email,
    purpose: 'EMAIL_VERIFICATION',
    tokenHash: sha256(rawVerifyToken),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
  });

  const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${rawVerifyToken}`;
  const mailContent = buildVerificationEmail({ fullName: user.fullName, verifyUrl });
  sendEmail({ to: email, ...mailContent }).catch(() => {});
}

export async function requestPasswordReset(email) {
  const user = await User.findOne({ email });
  if (!user) {
    // Prevent account enumeration
    return;
  }

  const rawToken = generateSecureToken(32);
  await VerificationToken.create({
    userId: user._id,
    identifier: email,
    purpose: 'PASSWORD_RESET',
    tokenHash: sha256(rawToken),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000)
  });

  const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${rawToken}`;
  const mailContent = buildPasswordResetEmail({ fullName: user.fullName, resetUrl });
  sendEmail({ to: email, ...mailContent }).catch(() => {});
}

export async function resetUserPassword({ token, newPassword }, req) {
  const record = await VerificationToken.findOne({
    tokenHash: sha256(token),
    purpose: 'PASSWORD_RESET',
    consumedAt: null,
    expiresAt: { $gt: new Date() }
  });

  if (!record) {
    throw new BadRequestError('Password reset token is invalid or expired', [], 'INVALID_RESET_TOKEN');
  }

  record.consumedAt = new Date();
  await record.save();

  const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS);
  const user = await User.findByIdAndUpdate(
    record.userId,
    { $set: { passwordHash, passwordChangedAt: new Date() } },
    { new: true }
  );

  await logoutAllSessions(record.userId);
  await recordAuditLog({
    actorId: record.userId,
    actorRole: user?.role || 'USER',
    action: 'PASSWORD_RESET',
    resourceType: 'AUTH',
    resourceId: record.userId,
    req
  });

  return user;
}

export async function changeUserPassword(userId, { currentPassword, newPassword }, req) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || !user.passwordHash) {
    throw new BadRequestError('Password change is not available for this account');
  }
  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new UnauthorizedError('Current password is incorrect', 'INVALID_CURRENT_PASSWORD');
  }

  user.passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS);
  user.passwordChangedAt = new Date();
  await user.save();

  await logoutAllSessions(userId);
  await recordAuditLog({
    actorId: userId,
    actorRole: user.role,
    action: 'PASSWORD_CHANGED',
    resourceType: 'AUTH',
    resourceId: userId,
    req
  });
}

export async function loginOrRegisterWithGoogle({ credential, accessToken }, req) {
  let profile = null;

  if (credential) {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.email) {
      throw new UnauthorizedError('Invalid or expired Google ID token', 'GOOGLE_AUTH_FAILED');
    }
    if (env.GOOGLE_CLIENT_ID && data.aud !== env.GOOGLE_CLIENT_ID) {
      throw new UnauthorizedError('Google token audience mismatch', 'GOOGLE_AUDIENCE_MISMATCH');
    }
    if (data.email_verified !== true && data.email_verified !== 'true') {
      throw new UnauthorizedError('Google email is not verified', 'GOOGLE_EMAIL_UNVERIFIED');
    }
    profile = {
      email: String(data.email).trim().toLowerCase(),
      fullName: data.name || data.email.split('@')[0],
      avatarUrl: data.picture || ''
    };
  } else if (accessToken) {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.email) {
      throw new UnauthorizedError('Invalid or expired Google access token', 'GOOGLE_AUTH_FAILED');
    }
    profile = {
      email: String(data.email).trim().toLowerCase(),
      fullName: data.name || data.email.split('@')[0],
      avatarUrl: data.picture || ''
    };
  } else {
    throw new BadRequestError('Google credential or accessToken is required');
  }

  let user = await User.findOne({ email: profile.email });
  let isNewUser = false;

  if (!user) {
    isNewUser = true;
    user = await User.create({
      fullName: profile.fullName,
      email: profile.email,
      profileImage: profile.avatarUrl,
      role: ROLES.USER,
      accountStatus: ACCOUNT_STATUS.ACTIVE,
      emailVerified: true,
      authProvider: 'google',
      lastLoginAt: new Date()
    });
  } else {
    if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
      throw new ForbiddenError(`Account is ${user.accountStatus.toLowerCase()}`, 'ACCOUNT_INACTIVE');
    }
    user.emailVerified = true;
    if (!user.profileImage && profile.avatarUrl) user.profileImage = profile.avatarUrl;
    user.lastLoginAt = new Date();
    await user.save();
  }

  if (isNewUser) {
    sendEmail({
      to: user.email,
      subject: 'Welcome to NOW 9 • Citizen Opinion Platform',
      html: `<div style="font-family:sans-serif;padding:16px"><h2>Welcome to NOW 9, ${user.fullName}!</h2><p>Your Google account is now linked. You can participate in surveys, live polls, Boss of House voting, and live debates.</p></div>`
    }).catch(() => {});
  }

  const tokens = await issueSessionTokens(user, req);
  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: isNewUser ? 'GOOGLE_USER_REGISTERED' : 'GOOGLE_USER_LOGIN',
    resourceType: 'AUTH',
    resourceId: user._id,
    req
  });

  return { user: user.toJSON(), ...tokens, isNewUser };
}
