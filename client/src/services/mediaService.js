import { api } from './api';

export const mediaService = {
  async uploadFile(file, { folder = 'videos', resourceType = 'VIDEO', visibility = 'PUBLIC' } = {}) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);
    formData.append('resourceType', resourceType);
    formData.append('visibility', visibility);
    const res = await api.post('/media/upload', formData);
    return res.data;
  },

  async getPresignedUpload(payload) {
    const res = await api.post('/media/presign', payload);
    return res.data;
  }
};
