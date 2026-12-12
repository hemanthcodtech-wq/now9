import { z } from 'zod';
import { Constituency } from '../models/Constituency.js';
import { ALL_AP_TELANGANA_CONSTITUENCIES, getDefaultOptionsForState } from '../data/apTelanganaConstituencies.js';
import { ROLES } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { buildSafeRegex, parsePagination } from '../utils/pagination.js';
import { NotFoundError, ConflictError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/audit.service.js';
import { emitSocketEvent } from '../sockets/index.js';
import { cacheStore } from '../config/redis.js';
import { ConstituencySearchIndex } from '../utils/dsaSearch.js';

const optionSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(160),
  teluguName: z.string().trim().max(200).optional().default(''),
  candidate: z.string().trim().max(160).optional().default(''),
  symbol: z.string().trim().max(20).optional().default('🗳️'),
  color: z.string().trim().max(30).optional().default('#F59E0B'),
  isKutami: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
  displayOrder: z.number().int().optional()
});

export const updateConstituencyOptionsSchema = {
  body: z.object({
    options: z.array(optionSchema).min(2)
  })
};

export const upsertConstituencySchema = {
  body: z.object({
    constituencyKey: z.string().trim().min(2).max(100).optional(),
    code: z.string().trim().min(2).max(20).optional(),
    assemblyNumber: z.number().int().min(1).optional().default(999),
    name: z.string().trim().min(2).max(200),
    teluguName: z.string().trim().optional().default(''),
    state: z.enum(['Andhra Pradesh', 'Telangana']),
    district: z.string().trim().min(2).max(120),
    parliament: z.string().trim().optional().default(''),
    locality: z.string().trim().optional().default(''),
    pincode: z.string().trim().optional().default(''),
    reservedCategory: z.enum(['GEN', 'SC', 'ST']).optional().default('GEN'),
    options: z.array(optionSchema).min(2).optional()
  })
};

export const updateConstituencyMetaSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(200).optional(),
    teluguName: z.string().trim().optional(),
    district: z.string().trim().min(2).max(120).optional(),
    parliament: z.string().trim().optional(),
    locality: z.string().trim().optional(),
    pincode: z.string().trim().optional(),
    isActive: z.boolean().optional()
  })
};

/**
 * Ensures the 294 AP & Telangana constituencies exist in MongoDB if the collection is empty
 * (so fresh deployments or empty test DBs resolve immediately).
 */
export async function ensureConstituenciesSeeded() {
  const existingCount = await Constituency.estimatedDocumentCount();
  if (existingCount > 0) return;
  try {
    await Constituency.insertMany(ALL_AP_TELANGANA_CONSTITUENCIES, { ordered: false });
    await cacheStore.del('constituencies:index');
  } catch {
    // Ignore duplicate key races under concurrent requests
  }
}

async function getConstituencySearchIndex() {
  return cacheStore.coalesce('constituencies:index', 300, async () => {
    await ensureConstituenciesSeeded();
    const docs = await Constituency.find({ isActive: true })
      .sort({ state: 1, assemblyNumber: 1 })
      .select('-__v')
      .lean();
    return new ConstituencySearchIndex(docs);
  });
}

export const listConstituencies = asyncHandler(async (req, res) => {
  await ensureConstituenciesSeeded();
  const limit = Math.min(Math.max(parseInt(req.query.limit || '350', 10), 1), 500);
  const page = Math.max(parseInt(req.query.page || '1', 10), 1);
  const skip = (page - 1) * limit;

  if (req.query.includeInactive !== 'true') {
    const index = await getConstituencySearchIndex();
    const matched = index.query({
      state: req.query.state,
      district: req.query.district,
      search: req.query.search
    });
    const paged = matched.slice(skip, skip + limit);
    return sendPaginated(res, {
      message: 'Constituencies fetched',
      data: paged,
      page,
      limit,
      total: matched.length
    });
  }

  const filter = {};
  if (req.query.state && req.query.state !== 'All') {
    filter.state = req.query.state;
  }
  if (req.query.district) {
    filter.district = buildSafeRegex(req.query.district);
  }
  const searchRegex = buildSafeRegex(req.query.search);
  if (searchRegex) {
    filter.$or = [
      { name: searchRegex },
      { constituencyKey: searchRegex },
      { code: searchRegex },
      { district: searchRegex },
      { locality: searchRegex },
      { parliament: searchRegex },
      { pincode: searchRegex }
    ];
  }

  const [items, total] = await Promise.all([
    Constituency.find(filter)
      .sort({ state: 1, assemblyNumber: 1 })
      .skip(skip)
      .limit(limit)
      .select('-__v')
      .lean(),
    Constituency.countDocuments(filter)
  ]);

  return sendPaginated(res, {
    message: 'Constituencies fetched',
    data: items,
    page,
    limit,
    total
  });
});

export const getConstituency = asyncHandler(async (req, res) => {
  const index = await getConstituencySearchIndex();
  const rawKey = decodeURIComponent(req.params.key).trim();
  const cachedMatch = index.getByKeyOrCode(rawKey);
  if (cachedMatch) {
    return sendSuccess(res, { data: cachedMatch });
  }

  const lowerKey = rawKey.toLowerCase();
  const upperCode = rawKey.toUpperCase();
  const item = await Constituency.findOne({
    $or: [{ constituencyKey: lowerKey }, { code: upperCode }]
  })
    .select('-__v')
    .lean();

  if (!item) throw new NotFoundError('Constituency not found');
  return sendSuccess(res, { data: item });
});

export const createConstituency = asyncHandler(async (req, res) => {
  const payload = req.body;
  const rawSlug = String(payload.constituencyKey || payload.name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const key = rawSlug || `const-${Date.now().toString(36)}`;
  const statePrefix = payload.state === 'Telangana' ? 'TS' : 'AP';
  const code = String(payload.code || `${statePrefix}-${Math.floor(300 + (Date.now() % 690))}`)
    .trim()
    .toUpperCase();

  const existing = await Constituency.findOne({
    $or: [{ constituencyKey: key }, { code }]
  }).lean();
  if (existing) {
    throw new ConflictError(`Constituency already exists (${existing.name} / ${existing.code})`);
  }

  const options =
    payload.options && payload.options.length >= 2
      ? payload.options.map((opt, idx) => ({ ...opt, displayOrder: opt.displayOrder ?? idx }))
      : getDefaultOptionsForState(payload.state, payload.name);

  const created = await Constituency.create({
    ...payload,
    constituencyKey: key,
    code,
    options,
    adminCustomized: Boolean(payload.options),
    updatedBy: req.user._id
  });

  await cacheStore.del('constituencies:index');
  emitSocketEvent('public', 'constituencies:updated', { constituencyKey: key });
  emitSocketEvent('admin', 'constituencies:updated', { constituencyKey: key });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'CONSTITUENCY_CREATED',
    resourceType: 'CONSTITUENCY',
    resourceId: created._id,
    metadata: { constituencyKey: key, code: created.code },
    req
  });

  return sendSuccess(res, { statusCode: 201, message: 'Constituency created', data: created });
});

export const updateConstituency = asyncHandler(async (req, res) => {
  const rawKey = decodeURIComponent(req.params.key).trim().toLowerCase();
  const item = await Constituency.findOne({
    $or: [{ constituencyKey: rawKey }, { code: rawKey.toUpperCase() }]
  });
  if (!item) throw new NotFoundError('Constituency not found');

  Object.assign(item, req.body, { updatedBy: req.user._id });
  await item.save();
  await cacheStore.del('constituencies:index');

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'CONSTITUENCY_UPDATED',
    resourceType: 'CONSTITUENCY',
    resourceId: item._id,
    metadata: { constituencyKey: item.constituencyKey },
    req
  });

  emitSocketEvent('public', 'constituency:updated', { constituencyKey: item.constituencyKey, constituency: item });
  return sendSuccess(res, { message: 'Constituency updated', data: item });
});

export const updateConstituencyOptions = asyncHandler(async (req, res) => {
  await ensureConstituenciesSeeded();
  const rawKey = decodeURIComponent(req.params.key).trim().toLowerCase();
  const item = await Constituency.findOne({
    $or: [{ constituencyKey: rawKey }, { code: rawKey.toUpperCase() }]
  });
  if (!item) throw new NotFoundError('Constituency not found');

  const normalizedOptions = req.body.options.map((opt, idx) => ({
    id: String(opt.id).toLowerCase().trim(),
    name: opt.name.trim(),
    teluguName: opt.teluguName || '',
    candidate: opt.candidate || '',
    symbol: opt.symbol || '🗳️',
    color: opt.color || '#F59E0B',
    isKutami: Boolean(opt.isKutami),
    active: opt.active !== false,
    displayOrder: typeof opt.displayOrder === 'number' ? opt.displayOrder : idx
  }));

  item.options = normalizedOptions;
  item.adminCustomized = true;
  item.updatedBy = req.user._id;
  await item.save();
  await cacheStore.del('constituencies:index');

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'CONSTITUENCY_OPTIONS_UPDATED',
    resourceType: 'CONSTITUENCY',
    resourceId: item._id,
    metadata: { constituencyKey: item.constituencyKey, optionCount: normalizedOptions.length },
    req
  });

  emitSocketEvent('public', 'constituency:options_updated', {
    constituencyKey: item.constituencyKey,
    options: item.options
  });

  return sendSuccess(res, {
    message: 'Constituency voting options saved to database',
    data: item
  });
});

export const resetConstituencyOptions = asyncHandler(async (req, res) => {
  const rawKey = decodeURIComponent(req.params.key).trim().toLowerCase();
  const item = await Constituency.findOne({
    $or: [{ constituencyKey: rawKey }, { code: rawKey.toUpperCase() }]
  });
  if (!item) throw new NotFoundError('Constituency not found');

  const baseName = item.name.replace(/\s*Assembly\s*Constituency\s*/gi, '').trim();
  item.options = getDefaultOptionsForState(item.state, baseName);
  item.adminCustomized = false;
  item.updatedBy = req.user._id;
  await item.save();
  await cacheStore.del('constituencies:index');

  emitSocketEvent('public', 'constituency:options_updated', {
    constituencyKey: item.constituencyKey,
    options: item.options
  });

  return sendSuccess(res, {
    message: 'Constituency voting options reset to state defaults',
    data: item
  });
});
