import { z } from 'zod';
import { Category } from '../models/Category.js';
import { Survey } from '../models/Survey.js';
import { Poll } from '../models/Poll.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { slugify } from '../utils/slug.js';
import { NotFoundError, ConflictError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/audit.service.js';

export const categoryBodySchema = {
  body: z.object({
    name: z.string().trim().min(2).max(100),
    slug: z.string().trim().optional(),
    badge: z.string().trim().max(100).optional(),
    description: z.string().trim().max(1000).optional(),
    image: z.string().trim().optional(),
    icon: z.string().trim().optional(),
    displayOrder: z.number().int().min(0).optional(),
    parentCategoryId: z.string().nullable().optional(),
    featuredTopics: z.array(z.string()).optional(),
    active: z.boolean().optional()
  })
};

export const categoryUpdateSchema = {
  body: categoryBodySchema.body.partial()
};

export const reorderCategoriesSchema = {
  body: z.object({
    orderedIds: z.array(z.string().min(1)).min(1)
  })
};

export const listCategories = asyncHandler(async (req, res) => {
  const filter = req.query.includeInactive === 'true' ? {} : { active: true };
  const categories = await Category.find(filter).sort({ displayOrder: 1, name: 1 }).lean();

  const [surveyCounts, pollCounts] = await Promise.all([
    Survey.aggregate([{ $match: { status: 'PUBLISHED' } }, { $group: { _id: '$categoryId', count: { $sum: 1 } } }]),
    Poll.aggregate([{ $match: { status: 'PUBLISHED' } }, { $group: { _id: '$categoryId', count: { $sum: 1 } } }])
  ]);

  const surveyMap = new Map(surveyCounts.map((c) => [String(c._id), c.count]));
  const pollMap = new Map(pollCounts.map((c) => [String(c._id), c.count]));

  const enriched = categories.map((cat) => ({
    ...cat,
    surveyCount: surveyMap.get(String(cat._id)) || 0,
    pollCount: pollMap.get(String(cat._id)) || 0
  }));

  return sendSuccess(res, { message: 'Categories fetched', data: enriched });
});

export const getCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id).lean();
  if (!category) throw new NotFoundError('Category not found');
  return sendSuccess(res, { data: category });
});

export const createCategory = asyncHandler(async (req, res) => {
  const slug = req.body.slug ? slugify(req.body.slug) : slugify(req.body.name);
  const exists = await Category.findOne({ slug });
  if (exists) throw new ConflictError('Category with this slug already exists');

  const category = await Category.create({ ...req.body, slug });
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'CATEGORY_CREATED',
    resourceType: 'CATEGORY',
    resourceId: category._id,
    changes: req.body,
    req
  });
  return sendSuccess(res, { statusCode: 201, message: 'Category created', data: category });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const updates = { ...req.body };
  if (updates.slug) updates.slug = slugify(updates.slug);
  const category = await Category.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
  if (!category) throw new NotFoundError('Category not found');
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'CATEGORY_UPDATED',
    resourceType: 'CATEGORY',
    resourceId: category._id,
    changes: updates,
    req
  });
  return sendSuccess(res, { message: 'Category updated', data: category });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findByIdAndDelete(req.params.id);
  if (!category) throw new NotFoundError('Category not found');
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'CATEGORY_DELETED',
    resourceType: 'CATEGORY',
    resourceId: req.params.id,
    req
  });
  return sendSuccess(res, { message: 'Category deleted' });
});

export const reorderCategories = asyncHandler(async (req, res) => {
  const ops = req.body.orderedIds.map((id, idx) => ({
    updateOne: {
      filter: { _id: id },
      update: { $set: { displayOrder: idx } }
    }
  }));
  await Category.bulkWrite(ops);
  return sendSuccess(res, { message: 'Categories reordered' });
});
