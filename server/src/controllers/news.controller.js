import { z } from 'zod';
import { NewsItem } from '../models/NewsItem.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { buildSafeRegex, parsePagination } from '../utils/pagination.js';
import { NotFoundError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from '../services/audit.service.js';
import { cacheStore } from '../config/redis.js';

export const createNewsSchema = {
  body: z.object({
    title: z.string().trim().min(3).max(300),
    summary: z.string().trim().max(2000).optional(),
    content: z.string().trim().max(10000).optional(),
    language: z.enum(['en', 'te']).optional(),
    tag: z.string().trim().max(50).optional(),
    category: z.string().trim().max(80).default('Telangana'),
    district: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).default('Telangana'),
    source: z.string().trim().max(120).optional(),
    thumbnailUrl: z.string().optional(),
    isBreaking: z.boolean().optional(),
    weight: z.number().int().min(0).max(100).optional()
  })
};

export const updateNewsSchema = {
  body: z.object({
    title: z.string().trim().min(3).max(300).optional(),
    summary: z.string().trim().max(2000).optional(),
    content: z.string().trim().max(10000).optional(),
    language: z.enum(['en', 'te']).optional(),
    tag: z.string().trim().max(50).optional(),
    category: z.string().trim().max(80).optional(),
    district: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    source: z.string().trim().max(120).optional(),
    thumbnailUrl: z.string().optional(),
    isBreaking: z.boolean().optional(),
    weight: z.number().int().min(0).max(100).optional()
  })
};

const TAG_COLORS = {
  Breaking: 'bg-red-500/20 text-red-400 border-red-500/30',
  Mahabubnagar: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
  Hyderabad: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  Telangana: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  'Andhra Pradesh': 'bg-sky-500/20 text-sky-400 border-sky-500/30',
  'Elections 2026': 'bg-rose-500/20 text-rose-300 border-rose-500/30'
};

export const listNews = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'views', 'weight']);
  const filter = {};
  if (req.query.category && req.query.category !== 'All') {
    filter.category = req.query.category;
  }
  if (req.query.state) filter.state = req.query.state;
  if (req.query.isBreaking === 'true') filter.isBreaking = true;
  if (req.query.language && ['en', 'te'].includes(req.query.language)) filter.language = req.query.language;
  const searchRegex = buildSafeRegex(req.query.search);
  if (searchRegex) {
    filter.$or = [{ title: searchRegex }, { summary: searchRegex }, { category: searchRegex }];
  }

  const [items, total] = await Promise.all([
    NewsItem.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    NewsItem.countDocuments(filter)
  ]);

  return sendPaginated(res, { message: 'News fetched', data: items, page, limit, total });
});

export const createNews = asyncHandler(async (req, res) => {
  const category = req.body.category || 'Telangana';
  const isBreaking = req.body.isBreaking ?? category === 'Elections 2026';
  const tag = req.body.tag || (isBreaking ? 'Breaking' : category);

  const item = await NewsItem.create({
    ...req.body,
    tag,
    tagColor: TAG_COLORS[tag] || TAG_COLORS[category] || 'bg-amber-500/20 text-amber-300 border-amber-400/30',
    isBreaking,
    summary: req.body.summary || `${category} latest update and citizen report.`,
    createdBy: req.user._id
  });

  await Promise.all([cacheStore.del('public:home'), cacheStore.clearPrefix('admin:dashboard:')]);
  emitSocketEvent('public', 'news:published', item);
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'NEWS_PUBLISHED',
    resourceType: 'NEWS',
    resourceId: item._id,
    req
  });

  return sendSuccess(res, { statusCode: 201, message: 'News published', data: item });
});

export const markNewsRead = asyncHandler(async (req, res) => {
  const item = await NewsItem.findByIdAndUpdate(
    req.params.id,
    { $inc: { views: 1 } },
    { new: true }
  );
  if (!item) throw new NotFoundError('News item not found');

  await CustomerActivity.create({
    userId: req.user?._id || null,
    type: 'news',
    title: 'News Article Read',
    detail: `Citizen opened news: "${item.title}"`,
    location: `${item.category || 'Regional'} News`,
    icon: '📰',
    badgeColor: 'blue',
    badgeText: item.tag || 'News Read'
  });

  return sendSuccess(res, { data: item });
});

export const deleteNews = asyncHandler(async (req, res) => {
  const item = await NewsItem.findByIdAndDelete(req.params.id);
  if (!item) throw new NotFoundError('News item not found');
  await Promise.all([cacheStore.del('public:home'), cacheStore.clearPrefix('admin:dashboard:')]);
  emitSocketEvent('public', 'news:published', { deletedId: req.params.id });
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'NEWS_DELETED',
    resourceType: 'NEWS',
    resourceId: req.params.id,
    req
  });
  return sendSuccess(res, { message: 'News deleted' });
});

export const updateNews = asyncHandler(async (req, res) => {
  const existing = await NewsItem.findById(req.params.id);
  if (!existing) throw new NotFoundError('News item not found');

  const nextCategory = req.body.category || existing.category;
  const nextIsBreaking = req.body.isBreaking ?? (nextCategory === 'Elections 2026' ? true : existing.isBreaking);
  const nextTag = req.body.tag || (nextIsBreaking ? 'Breaking' : nextCategory);

  Object.assign(existing, req.body, {
    category: nextCategory,
    isBreaking: nextIsBreaking,
    tag: nextTag,
    tagColor: TAG_COLORS[nextTag] || TAG_COLORS[nextCategory] || existing.tagColor
  });
  await existing.save();

  await Promise.all([cacheStore.del('public:home'), cacheStore.clearPrefix('admin:dashboard:')]);
  emitSocketEvent('public', 'news:published', existing);
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'NEWS_UPDATED',
    resourceType: 'NEWS',
    resourceId: existing._id,
    req
  });

  return sendSuccess(res, { message: 'News updated', data: existing });
});
