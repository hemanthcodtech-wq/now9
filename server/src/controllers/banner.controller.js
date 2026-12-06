import { z } from 'zod';
import { Banner } from '../models/Banner.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { NotFoundError } from '../utils/ApiError.js';

export const bannerSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(200),
    subtitle: z.string().trim().max(300).optional(),
    image: z.string().min(1),
    mobileImage: z.string().optional(),
    link: z.string().optional(),
    buttonText: z.string().optional(),
    placement: z.enum(['HOME_HERO', 'HOME_SECONDARY', 'SURVEY_TOP', 'POLL_TOP']).default('HOME_HERO'),
    displayOrder: z.number().int().min(0).optional(),
    startDate: z.string().datetime().nullable().optional(),
    endDate: z.string().datetime().nullable().optional(),
    active: z.boolean().optional()
  })
};

export const listBanners = asyncHandler(async (_req, res) => {
  const banners = await Banner.find().sort({ displayOrder: 1, createdAt: -1 }).lean();
  return sendSuccess(res, { data: banners });
});

export const createBanner = asyncHandler(async (req, res) => {
  const banner = await Banner.create(req.body);
  return sendSuccess(res, { statusCode: 201, message: 'Banner created', data: banner });
});

export const updateBanner = asyncHandler(async (req, res) => {
  const banner = await Banner.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
  if (!banner) throw new NotFoundError('Banner not found');
  return sendSuccess(res, { message: 'Banner updated', data: banner });
});

export const deleteBanner = asyncHandler(async (req, res) => {
  const banner = await Banner.findByIdAndDelete(req.params.id);
  if (!banner) throw new NotFoundError('Banner not found');
  return sendSuccess(res, { message: 'Banner deleted' });
});

export const reorderBanners = asyncHandler(async (req, res) => {
  const ops = (req.body.orderedIds || []).map((id, idx) => ({
    updateOne: { filter: { _id: id }, update: { $set: { displayOrder: idx } } }
  }));
  if (ops.length) await Banner.bulkWrite(ops);
  return sendSuccess(res, { message: 'Banners reordered' });
});
