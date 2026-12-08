import { api, invalidateApiGetCache } from './api';

export const socialService = {
  async getFeed({ tab = 'feed', category = 'All', search = '', before = null, page = 1, limit = 15 } = {}) {
    const params = new URLSearchParams({
      tab,
      category,
      page: String(page),
      limit: String(limit)
    });
    if (search) params.set('search', search);
    if (before) params.set('before', before);
    return api.get(`/social/feed?${params.toString()}`);
  },

  async getStories() {
    return api.get('/social/stories');
  },

  async getActiveLive() {
    return api.get('/social/live');
  },

  async getCreatorProfile(handle) {
    return api.get(`/social/profile/${encodeURIComponent(handle)}`);
  },

  async createPost(payload) {
    const res = await api.post('/social/posts', payload);
    invalidateApiGetCache('/social');
    return res;
  },

  async startLiveStream(payload) {
    const res = await api.post('/social/live/start', payload);
    invalidateApiGetCache('/social');
    return res;
  },

  async endLiveStream(id) {
    const res = await api.post(`/social/live/${encodeURIComponent(id)}/end`, {});
    invalidateApiGetCache('/social');
    return res;
  },

  async toggleLike(id) {
    const res = await api.post(`/social/posts/${encodeURIComponent(id)}/like`, {});
    invalidateApiGetCache('/social');
    return res;
  },

  async toggleSave(id) {
    const res = await api.post(`/social/posts/${encodeURIComponent(id)}/save`, {});
    invalidateApiGetCache('/social');
    return res;
  },

  async trackView(id) {
    return api.post(`/social/posts/${encodeURIComponent(id)}/view`, {}).catch(() => null);
  },

  async trackShare(id) {
    return api.post(`/social/posts/${encodeURIComponent(id)}/share`, {}).catch(() => null);
  },

  async listComments(id) {
    return api.get(`/social/posts/${encodeURIComponent(id)}/comments`, { noCache: true });
  },

  async addComment(id, payload) {
    const res = await api.post(`/social/posts/${encodeURIComponent(id)}/comments`, payload);
    invalidateApiGetCache('/social');
    return res;
  },

  async toggleFollow({ targetHandle, targetName }) {
    const res = await api.post('/social/follow', { targetHandle, targetName });
    invalidateApiGetCache('/social');
    return res;
  },

  async deletePost(id) {
    const res = await api.del(`/social/posts/${encodeURIComponent(id)}`);
    invalidateApiGetCache('/social');
    return res;
  }
};
