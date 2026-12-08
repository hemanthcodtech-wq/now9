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
  updateNews: (id, payload) => api.patch(`/news/${id}`, payload),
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
  getBossState: () => api.get('/boss/state'),
  addBossContestant: (payload) => api.post('/boss/contestants', payload),
  updateBossContestant: (id, payload) => api.put(`/boss/contestants/${id}`, payload),
  deleteBossContestant: (id) => api.del(`/boss/contestants/${id}`),
  resetBossVotes: (payload = {}) => api.post('/boss/reset', payload),
  getMyBossVote: () => api.get('/boss/my-vote'),
  voteBossContestant: (contestantId) => api.post('/boss/vote', { contestantId }),
  createBossTask: (payload) => api.post('/boss/tasks', payload),
  completeBossTask: (taskId, winnerContestantId) =>
    api.post(`/boss/tasks/${taskId}/complete`, { winnerContestantId }),
  deleteBossTask: (taskId) => api.del(`/boss/tasks/${taskId}`),
  createBossVideo: (payload) => api.post('/boss/videos', payload),
  trackBossVideoView: (videoId) => api.post(`/boss/videos/${videoId}/view`, {}),
  deleteBossVideo: (videoId) => api.del(`/boss/videos/${videoId}`),
  eliminateBossContestant: (payload = {}) => api.post('/boss/eliminate', payload),
  crownBossWinner: (payload = {}) => api.post('/boss/crown-winner', payload),

  listNotifications: () => api.get('/notifications'),
  markAllNotificationsRead: () => api.patch('/notifications/read-all', {})
};
