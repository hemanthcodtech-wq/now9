import { z } from 'zod';
import { JobOffer } from '../models/JobOffer.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { buildSafeRegex } from '../utils/pagination.js';
import { NotFoundError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from '../services/audit.service.js';
import { cacheStore } from '../config/redis.js';
import { ROLES } from '../constants/roles.js';

function parseNumericSalary(salaryText = '', explicitMin) {
  if (typeof explicitMin === 'number' && !Number.isNaN(explicitMin) && explicitMin >= 0) {
    return explicitMin;
  }
  const matches = String(salaryText || '').replace(/,/g, '').match(/\d+/g);
  if (!matches || matches.length === 0) return 0;
  return Number(matches[0]) || 0;
}

export const createJobSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(200),
    role: z.string().trim().min(2).max(120),
    companyName: z.string().trim().max(150).optional(),
    description: z.string().trim().max(5000).optional(),
    salary: z.string().trim().max(120).optional(),
    salaryMin: z.coerce.number().min(0).optional(),
    location: z.string().trim().min(2).max(180),
    state: z.string().trim().max(80).optional(),
    jobType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'FREELANCE']).default('FULL_TIME'),
    workMode: z.enum(['ON_SITE', 'REMOTE', 'HYBRID']).default('ON_SITE'),
    contactPerson: z.string().trim().max(120).optional(),
    contactPhone: z.string().trim().max(60).optional(),
    contactEmail: z.string().trim().max(160).optional(),
    applyLink: z.string().trim().max(1000).optional(),
    photoUrl: z.string().trim().max(1000).optional(),
    language: z.enum(['en', 'te']).default('en'),
    isActive: z.boolean().optional()
  })
};

export const updateJobSchema = {
  body: createJobSchema.body.partial()
};

const SORT_MAP = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  salary_high: { salaryMin: -1, createdAt: -1 },
  salary_low: { salaryMin: 1, createdAt: -1 },
  most_viewed: { views: -1, createdAt: -1 },
  title_asc: { title: 1, createdAt: -1 }
};

function serializeJob(doc) {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    ...plain,
    id: String(plain._id)
  };
}

async function emitJobsSync(extra = {}) {
  await Promise.all([cacheStore.clearPrefix('jobs:'), cacheStore.clearPrefix('admin:dashboard:')]);
  emitSocketEvent('public', 'jobs:updated', extra);
  emitSocketEvent('admin', 'jobs:updated', extra);
}

export const listJobs = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 8));
  const skip = (page - 1) * limit;

  const isPrivileged = Boolean(req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role));
  const filter = {};

  if (!isPrivileged || req.query.includeInactive !== 'true') {
    filter.isActive = true;
  }

  if (req.query.jobType && req.query.jobType !== 'ALL') {
    filter.jobType = req.query.jobType;
  }
  if (req.query.workMode && req.query.workMode !== 'ALL') {
    filter.workMode = req.query.workMode;
  }
  if (req.query.language && ['en', 'te'].includes(req.query.language)) {
    filter.language = req.query.language;
  }
  if (req.query.role && req.query.role !== 'ALL') {
    const roleRegex = buildSafeRegex(req.query.role);
    if (roleRegex) filter.role = roleRegex;
  }
  if (req.query.location && req.query.location !== 'ALL') {
    const locRegex = buildSafeRegex(req.query.location);
    if (locRegex) {
      filter.$and = [...(filter.$and || []), { $or: [{ location: locRegex }, { state: locRegex }] }];
    }
  }

  const searchRegex = buildSafeRegex(req.query.search);
  if (searchRegex) {
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { title: searchRegex },
          { role: searchRegex },
          { companyName: searchRegex },
          { location: searchRegex },
          { description: searchRegex }
        ]
      }
    ];
  }

  const sort = SORT_MAP[req.query.sortBy] || SORT_MAP.newest;

  const [items, total] = await Promise.all([
    JobOffer.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    JobOffer.countDocuments(filter)
  ]);

  return sendPaginated(res, {
    message: 'Job offers fetched',
    data: items.map(serializeJob),
    page,
    limit,
    total
  });
});

export const createJob = asyncHandler(async (req, res) => {
  const salaryMin = parseNumericSalary(req.body.salary, req.body.salaryMin);

  const doc = await JobOffer.create({
    ...req.body,
    salaryMin,
    isActive: req.body.isActive !== false,
    photoUrl: String(req.body.photoUrl || '').trim(),
    applyLink: String(req.body.applyLink || '').trim(),
    createdBy: req.user._id
  });

  const payload = serializeJob(doc);
  await emitJobsSync({ type: 'created', job: payload });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'JOB_OFFER_CREATED',
    resourceType: 'JOB_OFFER',
    resourceId: doc._id,
    req
  });

  return sendSuccess(res, { statusCode: 201, message: 'Local job offer published', data: payload });
});

export const updateJob = asyncHandler(async (req, res) => {
  const doc = await JobOffer.findById(req.params.id);
  if (!doc) throw new NotFoundError('Job offer not found');

  const updates = { ...req.body };
  if (updates.salary !== undefined || updates.salaryMin !== undefined) {
    updates.salaryMin = parseNumericSalary(updates.salary ?? doc.salary, updates.salaryMin);
  }
  if (updates.photoUrl !== undefined) updates.photoUrl = String(updates.photoUrl || '').trim();
  if (updates.applyLink !== undefined) updates.applyLink = String(updates.applyLink || '').trim();

  Object.assign(doc, updates);
  await doc.save();

  const payload = serializeJob(doc);
  await emitJobsSync({ type: 'updated', job: payload });

  return sendSuccess(res, { message: 'Job offer updated', data: payload });
});

export const deleteJob = asyncHandler(async (req, res) => {
  const doc = await JobOffer.findByIdAndDelete(req.params.id);
  if (!doc) throw new NotFoundError('Job offer not found');

  await emitJobsSync({ type: 'deleted', id: String(doc._id) });
  return sendSuccess(res, { message: 'Job offer deleted' });
});

export const trackJobView = asyncHandler(async (req, res) => {
  const doc = await JobOffer.findByIdAndUpdate(
    req.params.id,
    { $inc: { views: 1 } },
    { new: true }
  ).lean();
  if (!doc) throw new NotFoundError('Job offer not found');
  return sendSuccess(res, { data: { id: String(doc._id), views: doc.views } });
});
