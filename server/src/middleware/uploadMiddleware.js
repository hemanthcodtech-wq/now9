import multer from 'multer';
import { env } from '../config/env.js';
import { BadRequestError } from '../utils/ApiError.js';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo']);
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]);

export function validateFileMagicBytes(buffer, mimeType) {
  if (!buffer || buffer.length < 4) return false;
  if (mimeType === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/gif') return buffer.subarray(0, 3).toString('ascii') === 'GIF';
  if (mimeType === 'image/webp') {
    return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  if (mimeType === 'application/pdf') return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  if (mimeType === 'video/mp4' || mimeType === 'video/quicktime') {
    return buffer.subarray(4, 8).toString('ascii') === 'ftyp' || buffer.length > 8;
  }
  return true;
}

const storage = multer.memoryStorage();

const maxBytes = Math.max(env.MAX_VIDEO_SIZE_MB, env.MAX_DOCUMENT_SIZE_MB, env.MAX_IMAGE_SIZE_MB) * 1024 * 1024;

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: maxBytes,
    files: 10
  },
  fileFilter(_req, file, cb) {
    const allowed =
      ALLOWED_IMAGE_MIMES.has(file.mimetype) ||
      ALLOWED_VIDEO_MIMES.has(file.mimetype) ||
      ALLOWED_DOC_MIMES.has(file.mimetype);

    if (!allowed) {
      return cb(new BadRequestError(`Unsupported file type: ${file.mimetype}`, [], 'INVALID_FILE_TYPE'));
    }
    return cb(null, true);
  }
});

export function enforceMediaLimits(file) {
  if (!file) throw new BadRequestError('File is required');
  if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
    const limit = env.MAX_IMAGE_SIZE_MB * 1024 * 1024;
    if (file.size > limit) {
      throw new BadRequestError(`Image exceeds ${env.MAX_IMAGE_SIZE_MB}MB limit`);
    }
  } else if (ALLOWED_VIDEO_MIMES.has(file.mimetype)) {
    const limit = env.MAX_VIDEO_SIZE_MB * 1024 * 1024;
    if (file.size > limit) {
      throw new BadRequestError(`Video exceeds ${env.MAX_VIDEO_SIZE_MB}MB limit`);
    }
  } else if (ALLOWED_DOC_MIMES.has(file.mimetype)) {
    const limit = env.MAX_DOCUMENT_SIZE_MB * 1024 * 1024;
    if (file.size > limit) {
      throw new BadRequestError(`Document exceeds ${env.MAX_DOCUMENT_SIZE_MB}MB limit`);
    }
  }

  if (!validateFileMagicBytes(file.buffer, file.mimetype)) {
    throw new BadRequestError('File signature does not match declared MIME type', [], 'INVALID_FILE_SIGNATURE');
  }
}
