import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ACCOUNT_STATUS, ROLE_PERMISSIONS, ROLES } from '../constants/roles.js';
import { ForbiddenError, UnauthorizedError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function extractAccessToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.now9_access_token) {
    return req.cookies.now9_access_token;
  }
  return null;
}

async function resolveAuthenticatedUser(token) {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new UnauthorizedError('User account no longer exists', 'USER_NOT_FOUND');
  }
  if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ForbiddenError(`Account is ${user.accountStatus.toLowerCase()}`, 'ACCOUNT_INACTIVE');
  }
  if (user.passwordChangedAt && decoded.iat) {
    const changedTs = Math.floor(user.passwordChangedAt.getTime() / 1000);
    if (decoded.iat < changedTs) {
      throw new UnauthorizedError('Session invalidated due to password or permission change', 'TOKEN_REVOKED');
    }
  }
  return user;
}

export const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractAccessToken(req);
  if (!token) {
    throw new UnauthorizedError('Authentication token required', 'AUTH_TOKEN_MISSING');
  }
  try {
    req.user = await resolveAuthenticatedUser(token);
    next();
  } catch (err) {
    if (err.statusCode) throw err;
    throw new UnauthorizedError('Invalid or expired access token', 'INVALID_TOKEN');
  }
});

export const optionalAuthenticate = asyncHandler(async (req, _res, next) => {
  const token = extractAccessToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    req.user = await resolveAuthenticatedUser(token);
  } catch {
    req.user = null;
  }
  next();
});

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError('Insufficient role permissions'));
    }
    return next();
  };
}

export function checkPermissions(...requiredPermissions) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (req.user.role === ROLES.SUPER_ADMIN) {
      return next();
    }
    const rolePerms = ROLE_PERMISSIONS[req.user.role] || [];
    const userPerms = new Set([...rolePerms, ...(req.user.permissions || [])]);
    const hasAll = requiredPermissions.every((perm) => userPerms.has(perm));
    if (!hasAll) {
      return next(new ForbiddenError('Missing required permission'));
    }
    return next();
  };
}

export function checkOwnership(getOwnerId, allowAdminOverride = true) {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }
    if (
      allowAdminOverride &&
      (req.user.role === ROLES.SUPER_ADMIN || req.user.role === ROLES.ADMIN)
    ) {
      return next();
    }
    const ownerId = await getOwnerId(req);
    if (!ownerId || String(ownerId) !== String(req.user._id)) {
      throw new ForbiddenError('You do not own this resource');
    }
    next();
  });
}
