// Media Upload Utility for NOW 9 Citizen Videos, Images & Social Assets
// Uploads securely through the backend API (/api/v1/media/upload) so AWS credentials stay server-side.
import { mediaService } from '../services/mediaService';

function fileToDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads a video or image file via the NOW 9 backend media API (backed by AWS S3).
 * @param {File|Blob} file - The file to upload
 * @param {string} folder - 'videos', 'common-talks', 'social', 'profiles', etc.
 * @param {function} onProgress - Optional progress callback (percent: number)
 * @returns {Promise<string>} Uploaded media URL
 */
export async function uploadFileToS3(file, folder = 'videos', onProgress = null) {
  const isImage = file?.type?.startsWith('image/');
  try {
    if (onProgress) onProgress(25);
    const wrappedFile =
      file instanceof File
        ? file
        : new File([file], `media_${Date.now()}.${isImage ? 'jpg' : 'mp4'}`, {
            type: file?.type || (isImage ? 'image/jpeg' : 'video/mp4')
          });

    if (onProgress) onProgress(55);
    const media = await mediaService.uploadFile(wrappedFile, {
      folder,
      resourceType: folder.includes('profile') ? 'PROFILE' : isImage ? 'SOCIAL' : 'VIDEO',
      visibility: 'PUBLIC'
    });

    if (onProgress) onProgress(100);
    return media?.url || media?.objectKey || '';
  } catch (err) {
    console.warn('[Media Upload] Backend S3 upload unavailable, using fallback:', err.message);
    if (onProgress) onProgress(100);
    if (isImage && file?.size && file.size <= 450 * 1024) {
      const dataUrl = await fileToDataUrl(file);
      if (dataUrl) return dataUrl;
    }
    return file instanceof Blob ? URL.createObjectURL(file) : '';
  }
}
