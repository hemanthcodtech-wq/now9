import { z } from 'zod';
import { Media } from '../models/Media.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { BadRequestError, NotFoundError } from '../utils/ApiError.js';
import { enforceMediaLimits } from '../middleware/uploadMiddleware.js';
import * as mediaService from '../services/media.service.js';

export const presignSchema = {
  body: z.object({
    fileName: z.string().trim().min(1).max(200),
    mimeType: z.string().trim().min(3).max(100),
    folder: z.string().trim().optional(),
    resourceType: z
      .enum(['PROFILE', 'SURVEY', 'POLL', 'CATEGORY', 'BANNER', 'BRANDING', 'VIDEO', 'SOCIAL', 'DOCUMENT', 'REPORT'])
      .optional(),
    visibility: z.enum(['PUBLIC', 'PRIVATE']).optional()
  })
};

export const uploadSingle = asyncHandler(async (req, res) => {
  enforceMediaLimits(req.file);
  const media = await mediaService.uploadMediaBuffer({
    file: req.file,
    folder: req.body.folder || 'documents',
    resourceType: req.body.resourceType || 'DOCUMENT',
    resourceId: req.body.resourceId || '',
    visibility: req.body.visibility || 'PRIVATE',
    uploadedBy: req.user?._id || null
  });
  return sendSuccess(res, { statusCode: 201, message: 'File uploaded', data: media });
});

export const uploadMultiple = asyncHandler(async (req, res) => {
  const files = req.files || [];
  if (files.length === 0) throw new BadRequestError('At least one file is required');
  files.forEach(enforceMediaLimits);

  const uploaded = await Promise.all(
    files.map((file) =>
      mediaService.uploadMediaBuffer({
        file,
        folder: req.body.folder || 'documents',
        resourceType: req.body.resourceType || 'DOCUMENT',
        resourceId: req.body.resourceId || '',
        visibility: req.body.visibility || 'PRIVATE',
        uploadedBy: req.user?._id || null
      })
    )
  );
  return sendSuccess(res, { statusCode: 201, message: 'Files uploaded', data: uploaded });
});

export const presignUpload = asyncHandler(async (req, res) => {
  const data = await mediaService.createPresignedUploadUrl({
    ...req.body,
    uploadedBy: req.user?._id || null
  });
  return sendSuccess(res, { statusCode: 201, message: 'Presigned upload URL generated', data });
});

export const getMedia = asyncHandler(async (req, res) => {
  const media = await Media.findById(req.params.id).lean();
  if (!media) throw new NotFoundError('Media not found');
  return sendSuccess(res, { data: media });
});

export const getAccessUrl = asyncHandler(async (req, res) => {
  const result = await mediaService.getMediaAccessUrl(req.params.id, req.user);
  return sendSuccess(res, { data: result });
});

export const deleteMedia = asyncHandler(async (req, res) => {
  await mediaService.deleteMediaRecord(req.params.id, req.user);
  return sendSuccess(res, { message: 'Media deleted' });
});
