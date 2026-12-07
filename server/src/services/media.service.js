import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { getS3Client, isS3Configured } from '../config/aws.js';
import { Media } from '../models/Media.js';
import { ServiceUnavailableError, NotFoundError, ForbiddenError } from '../utils/ApiError.js';
import { ROLES } from '../constants/roles.js';
import { logger } from '../config/logger.js';

const FOLDER_PREFIX_MAP = {
  profiles: 'now9/profiles',
  'surveys/covers': 'now9/surveys/covers',
  'surveys/questions': 'now9/surveys/questions',
  'polls/covers': 'now9/polls/covers',
  'polls/options': 'now9/polls/options',
  categories: 'now9/categories',
  banners: 'now9/banners',
  branding: 'now9/branding',
  videos: 'now9/videos',
  'boss-videos': 'now9/videos',
  'boss-house': 'now9/boss-house',
  news: 'now9/news',
  'common-talks': 'now9/videos',
  documents: 'now9/documents',
  reports: 'now9/reports'
};

export function resolveS3Key(folder = 'documents', originalName = 'file.bin') {
  const prefix = FOLDER_PREFIX_MAP[folder] || 'now9/documents';
  const cleanName = String(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${prefix}/${Date.now()}-${uuidv4().slice(0, 8)}-${cleanName}`;
}

export async function uploadMediaBuffer({
  file,
  folder = 'documents',
  resourceType = 'DOCUMENT',
  resourceId = '',
  visibility = 'PRIVATE',
  uploadedBy = null
}) {
  const client = getS3Client();
  if (!client || !isS3Configured()) {
    throw new ServiceUnavailableError(
      'AWS S3 storage is not configured. Set AWS_S3_BUCKET and credentials (or attach an EC2 IAM role).',
      'S3_NOT_CONFIGURED'
    );
  }

  const objectKey = resolveS3Key(folder, file.originalname);
  const putCommand = new PutObjectCommand({
    Bucket: env.AWS_S3_BUCKET,
    Key: objectKey,
    Body: file.buffer,
    ContentType: file.mimetype
  });

  await client.send(putCommand);

  const publicUrl =
    visibility === 'PUBLIC'
      ? `https://${env.AWS_S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/${objectKey}`
      : '';

  try {
    const media = await Media.create({
      originalName: file.originalname,
      objectKey,
      bucket: env.AWS_S3_BUCKET,
      url: publicUrl,
      mimeType: file.mimetype,
      size: file.size,
      uploadedBy,
      resourceType,
      resourceId,
      visibility
    });
    return media;
  } catch (dbErr) {
    // Cleanup orphaned S3 object if database persistence fails
    try {
      await client.send(new DeleteObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: objectKey }));
    } catch (cleanupErr) {
      logger.error('Failed to cleanup orphaned S3 object', { objectKey, error: cleanupErr.message });
    }
    throw dbErr;
  }
}

export async function createPresignedUploadUrl({
  fileName,
  mimeType,
  folder = 'videos',
  resourceType = 'VIDEO',
  visibility = 'PUBLIC',
  uploadedBy = null
}) {
  const client = getS3Client();
  if (!client || !isS3Configured()) {
    throw new ServiceUnavailableError(
      'AWS S3 storage is not configured. Set AWS_S3_BUCKET and credentials (or attach an EC2 IAM role).',
      'S3_NOT_CONFIGURED'
    );
  }

  const objectKey = resolveS3Key(folder, fileName);
  const command = new PutObjectCommand({
    Bucket: env.AWS_S3_BUCKET,
    Key: objectKey,
    ContentType: mimeType
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 300 });
  const publicUrl =
    visibility === 'PUBLIC'
      ? `https://${env.AWS_S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/${objectKey}`
      : '';

  const media = await Media.create({
    originalName: fileName,
    objectKey,
    bucket: env.AWS_S3_BUCKET,
    url: publicUrl,
    mimeType,
    size: 0,
    uploadedBy,
    resourceType,
    visibility
  });

  return { uploadUrl, publicUrl, objectKey, mediaId: media._id };
}

export async function getMediaAccessUrl(mediaId, user) {
  const media = await Media.findById(mediaId);
  if (!media) {
    throw new NotFoundError('Media record not found');
  }

  if (media.visibility === 'PRIVATE') {
    const isOwner = user && media.uploadedBy && String(media.uploadedBy) === String(user._id);
    const isAdmin = user && (user.role === ROLES.ADMIN || user.role === ROLES.SUPER_ADMIN);
    if (!isOwner && !isAdmin) {
      throw new ForbiddenError('Not authorized to access private media');
    }
  }

  const client = getS3Client();
  if (!client || !isS3Configured()) {
    throw new ServiceUnavailableError('AWS S3 is not configured', 'S3_NOT_CONFIGURED');
  }

  const command = new GetObjectCommand({
    Bucket: media.bucket,
    Key: media.objectKey
  });
  const signedUrl = await getSignedUrl(client, command, { expiresIn: 900 });
  return { media, signedUrl, expiresIn: 900 };
}

export async function deleteMediaRecord(mediaId, user) {
  const media = await Media.findById(mediaId);
  if (!media) {
    throw new NotFoundError('Media record not found');
  }

  const isOwner = user && media.uploadedBy && String(media.uploadedBy) === String(user._id);
  const isAdmin = user && (user.role === ROLES.ADMIN || user.role === ROLES.SUPER_ADMIN);
  if (!isOwner && !isAdmin) {
    throw new ForbiddenError('Not authorized to delete this media');
  }

  const refCount = await Media.countDocuments({ objectKey: media.objectKey, _id: { $ne: media._id } });
  if (refCount === 0 && isS3Configured()) {
    const client = getS3Client();
    await client.send(new DeleteObjectCommand({ Bucket: media.bucket, Key: media.objectKey }));
  }

  await media.deleteOne();
  return { deleted: true };
}
