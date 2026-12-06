import { api } from './api';

export const publicService = {
  getHome: () => api.get('/public/home'),
  getSettings: () => api.get('/public/settings'),
  recordCitizenSession: (payload) => api.post('/public/sessions/citizen', payload),
  recordActivity: (payload) => api.post('/public/activity', payload),

  listNews: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/news${qs ? `?${qs}` : ''}`);
  },
  publishNews: (payload) => api.post('/news', payload),
  markNewsRead: (id) => api.post(`/news/${id}/read`, {}),
  deleteNews: (id) => api.del(`/news/${id}`),

  listBroadcasts: () => api.get('/broadcasts'),
  startBroadcast: (payload) => api.post('/broadcasts/start', payload),
  stopBroadcast: () => api.post('/broadcasts/stop', {}),
  deleteBroadcast: (id) => api.del(`/broadcasts/${id}`),

  listVideos: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/videos${qs ? `?${qs}` : ''}`);
  },
  createVideo: (payload) => api.post('/videos', payload),
  likeVideo: (id) => api.post(`/videos/${id}/like`, {}),
  commentVideo: (id, payload) => api.post(`/videos/${id}/comments`, payload),
  deleteVideo: (id) => api.del(`/videos/${id}`),

  listBossContestants: () => api.get('/boss/contestants'),
  addBossContestant: (payload) => api.post('/boss/contestants', payload),
  updateBossContestant: (id, payload) => api.put(`/boss/contestants/${id}`, payload),
  deleteBossContestant: (id) => api.del(`/boss/contestants/${id}`),
  resetBossVotes: () => api.post('/boss/reset', {}),
  voteBossContestant: (contestantId) => api.post('/boss/vote', { contestantId }),

  listNotifications: () => api.get('/notifications'),
  markAllNotificationsRead: () => api.patch('/notifications/read-all', {})
};
