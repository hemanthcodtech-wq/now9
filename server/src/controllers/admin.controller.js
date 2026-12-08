import { z } from 'zod';
import { User } from '../models/User.js';
import { Survey } from '../models/Survey.js';
import { Poll } from '../models/Poll.js';
import { SurveyResponse } from '../models/SurveyResponse.js';
import { Vote } from '../models/Vote.js';
import { Report } from '../models/Report.js';
import { AuditLog } from '../models/AuditLog.js';
import { SiteSetting } from '../models/SiteSetting.js';
import { ContactMessage } from '../models/ContactMessage.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { ACCOUNT_STATUS, ROLES } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { buildSafeRegex, parsePagination } from '../utils/pagination.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/ApiError.js';
import { logoutAllSessions } from '../services/auth.service.js';
import { recordAuditLog } from '../services/audit.service.js';
import * as analyticsService from '../services/analytics.service.js';
import { env } from '../config/env.js';
import { isMailConfigured, verifyMailConnection } from '../config/mail.js';
import { sendEmail } from '../services/mail.service.js';

export const updateUserStatusSchema = {
  body: z.object({
    accountStatus: z.enum(Object.values(ACCOUNT_STATUS))
  })
};

export const updateUserRoleSchema = {
  body: z.object({
    role: z.enum(Object.values(ROLES)),
    permissions: z.array(z.string()).optional()
  })
};

export const updateSettingsSchema = {
  body: z.object({
    siteName: z.string().trim().min(1).max(120).optional(),
    logo: z.string().optional(),
    favicon: z.string().optional(),
    resultsEmbargoActive: z.boolean().optional(),
    contactInformation: z.record(z.string()).optional(),
    socialLinks: z.record(z.string()).optional(),
    SEOSettings: z.record(z.string()).optional(),
    featureFlags: z.record(z.boolean()).optional(),
    registrationSettings: z.record(z.boolean()).optional(),
    maintenanceSettings: z.record(z.any()).optional(),
    aboutContent: z.string().optional(),
    privacyPolicy: z.string().optional(),
    termsOfService: z.string().optional(),
    faqs: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
    announcements: z.array(z.record(z.any())).optional()
  })
};

export const updateContactMessageSchema = {
  body: z.object({
    status: z.enum(['NEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
    adminNote: z.string().trim().max(2000).optional()
  })
};

export const resolveReportSchema = {
  body: z.object({
    status: z.enum(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED']).optional(),
    resolution: z.string().trim().max(1000).optional()
  })
};

export const getDashboard = asyncHandler(async (req, res) => {
  const summary = await analyticsService.getDashboardSummary(req.query);
  return sendSuccess(res, { message: 'Dashboard metrics fetched', data: summary });
});

export const getAnalytics = asyncHandler(async (req, res) => {
  const analytics = await analyticsService.getDetailedAnalytics(req.query);
  return sendSuccess(res, { message: 'Analytics fetched', data: analytics });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'fullName', 'lastLoginAt']);
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.accountStatus) filter.accountStatus = req.query.accountStatus;
  const searchRegex = buildSafeRegex(req.query.search);
  if (searchRegex) {
    filter.$or = [{ fullName: searchRegex }, { email: searchRegex }, { mobileNumber: searchRegex }];
  }

  const [items, total] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    User.countDocuments(filter)
  ]);

  return sendPaginated(res, { data: items, page, limit, total });
});

export const getUserDetail = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).lean();
  if (!user) throw new NotFoundError('User not found');

  const [surveyCount, voteCount] = await Promise.all([
    SurveyResponse.countDocuments({ respondentId: user._id }),
    Vote.countDocuments({ userId: user._id })
  ]);

  return sendSuccess(res, {
    data: { user, participationSummary: { surveyCount, voteCount } }
  });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new NotFoundError('User not found');

  if (target.role === ROLES.SUPER_ADMIN && req.user.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Cannot modify a Super Admin account');
  }
  if (String(target._id) === String(req.user._id) && req.body.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new BadRequestError('Cannot deactivate or suspend your own active session');
  }

  target.accountStatus = req.body.accountStatus;
  await target.save();

  if (target.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    await logoutAllSessions(target._id);
  }

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'USER_STATUS_UPDATED',
    resourceType: 'USER',
    resourceId: target._id,
    changes: { accountStatus: req.body.accountStatus },
    req
  });

  return sendSuccess(res, { message: 'User status updated', data: target });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new NotFoundError('User not found');

  // Prevent privilege escalation: only SUPER_ADMIN can grant/modify ADMIN or SUPER_ADMIN
  const elevatedRoles = new Set([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
  if (
    (elevatedRoles.has(req.body.role) || elevatedRoles.has(target.role)) &&
    req.user.role !== ROLES.SUPER_ADMIN
  ) {
    throw new ForbiddenError('Only Super Admin can modify administrative roles');
  }

  if (String(target._id) === String(req.user._id) && req.body.role !== req.user.role) {
    throw new BadRequestError('Cannot change your own role');
  }

  target.role = req.body.role;
  if (req.body.permissions) {
    target.permissions = req.body.permissions;
  }
  target.passwordChangedAt = new Date();
  await target.save();
  await logoutAllSessions(target._id);

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'USER_ROLE_UPDATED',
    resourceType: 'USER',
    resourceId: target._id,
    changes: { role: req.body.role },
    req
  });

  return sendSuccess(res, { message: 'User role updated', data: target });
});

export const revokeUserSessions = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new NotFoundError('User not found');
  if (target.role === ROLES.SUPER_ADMIN && req.user.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Cannot revoke Super Admin sessions');
  }
  await logoutAllSessions(target._id);
  target.passwordChangedAt = new Date();
  await target.save();

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'USER_SESSIONS_REVOKED',
    resourceType: 'USER',
    resourceId: target._id,
    req
  });

  return sendSuccess(res, { message: 'User sessions revoked' });
});

export const listAdminSurveys = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'publishedAt', 'title']);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const [items, total] = await Promise.all([
    Survey.find(filter).populate('categoryId', 'name').sort(sort).skip(skip).limit(limit).lean(),
    Survey.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const listAdminPolls = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'totalVotes']);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const [items, total] = await Promise.all([
    Poll.find(filter).populate('categoryId', 'name').sort(sort).skip(skip).limit(limit).lean(),
    Poll.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const listAdminResponses = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'submittedAt']);
  const [items, total] = await Promise.all([
    SurveyResponse.find().populate('surveyId', 'title').sort(sort).skip(skip).limit(limit).lean(),
    SurveyResponse.countDocuments()
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const listAdminVotes = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt']);
  const [items, total] = await Promise.all([
    Vote.find().populate('pollId', 'title').sort(sort).skip(skip).limit(limit).lean(),
    Vote.countDocuments()
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt']);
  const filter = {};
  if (req.query.resourceType) filter.resourceType = req.query.resourceType;
  if (req.query.action) filter.action = req.query.action;
  const [items, total] = await Promise.all([
    AuditLog.find(filter).populate('actorId', 'fullName email role').sort(sort).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const listActivity = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt']);
  const filter = {};
  if (req.query.type && req.query.type !== 'all') filter.type = req.query.type;
  const searchRegex = buildSafeRegex(req.query.search);
  if (searchRegex) {
    filter.$or = [{ title: searchRegex }, { detail: searchRegex }, { location: searchRegex }];
  }
  const [items, total] = await Promise.all([
    CustomerActivity.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    CustomerActivity.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const clearActivity = asyncHandler(async (req, res) => {
  await CustomerActivity.deleteMany({});
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'ACTIVITY_FEED_CLEARED',
    resourceType: 'CUSTOMER_ACTIVITY',
    req
  });
  return sendSuccess(res, { message: 'Activity feed cleared' });
});

export const getSettings = asyncHandler(async (_req, res) => {
  let settings = await SiteSetting.findOne({ key: 'default' }).lean();
  if (!settings) {
    settings = await SiteSetting.create({ key: 'default' });
  }
  return sendSuccess(res, { data: settings });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const settings = await SiteSetting.findOneAndUpdate(
    { key: 'default' },
    { $set: { ...req.body, updatedBy: req.user._id } },
    { new: true, upsert: true }
  );
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'SITE_SETTINGS_UPDATED',
    resourceType: 'SITE_SETTING',
    resourceId: settings._id,
    changes: req.body,
    req
  });
  return sendSuccess(res, { message: 'Settings updated', data: settings });
});

export const listContactMessages = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'status']);
  const filter = req.query.status ? { status: req.query.status } : {};
  const [items, total] = await Promise.all([
    ContactMessage.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    ContactMessage.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const updateContactMessage = asyncHandler(async (req, res) => {
  const msg = await ContactMessage.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        status: req.body.status,
        adminNote: req.body.adminNote,
        assignedTo: req.user._id,
        repliedAt: req.body.status === 'RESOLVED' ? new Date() : undefined
      }
    },
    { new: true }
  );
  if (!msg) throw new NotFoundError('Contact message not found');
  return sendSuccess(res, { message: 'Contact message updated', data: msg });
});

export const listReports = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'status']);
  const filter = req.query.status ? { status: req.query.status } : {};
  const [items, total] = await Promise.all([
    Report.find(filter).populate('reportedBy', 'fullName email').sort(sort).skip(skip).limit(limit).lean(),
    Report.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const resolveReport = asyncHandler(async (req, res) => {
  const report = await Report.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        status: req.body.status || 'RESOLVED',
        resolution: req.body.resolution || '',
        reviewedBy: req.user._id,
        resolvedAt: new Date()
      }
    },
    { new: true }
  );
  if (!report) throw new NotFoundError('Report not found');
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'REPORT_REVIEWED',
    resourceType: 'REPORT',
    resourceId: report._id,
    changes: req.body,
    req
  });
  return sendSuccess(res, { message: 'Report updated', data: report });
});

export const testSmtpSchema = {
  body: z.object({
    to: z.string().trim().email().optional()
  })
};

export const getSmtpStatus = asyncHandler(async (_req, res) => {
  const configured = isMailConfigured();
  const verified = configured ? await verifyMailConnection() : false;
  return sendSuccess(res, {
    data: {
      configured,
      verified,
      host: env.SMTP_HOST || '',
      port: env.SMTP_PORT,
      from: env.EMAIL_FROM,
      googleOAuthConfigured: Boolean(env.GOOGLE_CLIENT_ID)
    }
  });
});

export const sendSmtpTestEmail = asyncHandler(async (req, res) => {
  const targetEmail = req.body?.to || req.user?.email || env.SMTP_USER;
  if (!isMailConfigured()) {
    throw new BadRequestError('SMTP credentials are not configured on server (SMTP_HOST, SMTP_USER, SMTP_PASS)', [], 'SMTP_NOT_CONFIGURED');
  }
  const result = await sendEmail({
    to: targetEmail,
    subject: 'NOW 9 SMTP Verification Test Email',
    html: `<div style="font-family:sans-serif;padding:16px"><h2>NOW 9 SMTP Working ✓</h2><p>Your SMTP delivery from <strong>${env.EMAIL_FROM}</strong> is verified and active.</p></div>`
  });
  if (!result.delivered) {
    throw new BadRequestError(`SMTP delivery failed: ${result.error || result.reason}`, [], 'SMTP_SEND_FAILED');
  }
  return sendSuccess(res, { message: `Test email sent to ${targetEmail}`, data: result });
});

export const exportPlatformReport = asyncHandler(async (req, res) => {
  const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
  const type = req.query.type === 'users' ? 'users' : 'ballots';
  const result = await analyticsService.generatePlatformReport({ format, type });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'REPORT_EXPORTED',
    resourceType: 'REPORT',
    changes: { format, type },
    req
  });

  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
  return res.status(200).send(result.body);
});
