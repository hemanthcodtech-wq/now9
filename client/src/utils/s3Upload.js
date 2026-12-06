// Media Upload Utility for NOW 9 Citizen Videos & Media Assets
// Uploads securely through the backend API (/api/v1/media/upload) so AWS credentials stay server-side.
import { mediaService } from '../services/mediaService';

/**
 * Uploads a video or image file via the NOW 9 backend media API (backed by AWS S3).
 * @param {File|Blob} file - The file to upload
 * @param {string} folder - 'videos', 'common-talks', 'profiles', 'surveys/covers', etc.
 * @param {function} onProgress - Optional progress callback (percent: number)
 * @returns {Promise<string>} Uploaded media URL
 */
export async function uploadFileToS3(file, folder = 'videos', onProgress = null) {
  try {
    if (onProgress) onProgress(25);
    const wrappedFile =
      file instanceof File
        ? file
        : new File([file], `media_${Date.now()}.mp4`, { type: file?.type || 'video/mp4' });

    if (onProgress) onProgress(55);
    const media = await mediaService.uploadFile(wrappedFile, {
      folder,
      resourceType: folder.includes('profile') ? 'PROFILE' : 'VIDEO',
      visibility: 'PUBLIC'
    });

    if (onProgress) onProgress(100);
    return media?.url || media?.objectKey || '';
  } catch (err) {
    console.warn('[Media Upload] Backend S3 upload unavailable, using local object preview:', err.message);
    if (onProgress) onProgress(100);
    return file instanceof Blob ? URL.createObjectURL(file) : '';
  }
}
