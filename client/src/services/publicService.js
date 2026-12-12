import { api, invalidateApiGetCache } from './api';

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
  getBroadcastAnalytics: () => api.get('/broadcasts/analytics', { noCache: true }),
  saveBroadcastRecording: async (payload) => {
    const res = await api.post('/broadcasts/recordings', payload);
    invalidateApiGetCache('/broadcasts');
    return res;
  },
  scheduleBroadcast: async (payload) => {
    const res = await api.post('/broadcasts/schedule', payload);
    invalidateApiGetCache('/broadcasts');
    return res;
  },
  startBroadcast: async (payload) => {
    const res = await api.post('/broadcasts/start', payload);
    invalidateApiGetCache('/broadcasts');
    return res;
  },
  updateBroadcast: async (id, payload) => {
    const res = await api.patch(`/broadcasts/${id}`, payload);
    invalidateApiGetCache('/broadcasts');
    return res;
  },
  stopBroadcast: async (payload = {}) => {
    const res = await api.post('/broadcasts/stop', payload);
    invalidateApiGetCache('/broadcasts');
    return res;
  },
  endBroadcastById: async (id, payload = {}) => {
    const res = await api.post(`/broadcasts/${id}/end`, payload);
    invalidateApiGetCache('/broadcasts');
    return res;
  },
  deleteBroadcast: async (id) => {
    const res = await api.del(`/broadcasts/${id}`);
    invalidateApiGetCache('/broadcasts');
    return res;
  },
  listBroadcastChat: (id) => api.get(`/broadcasts/${id}/chat`, { noCache: true }),
  postBroadcastChat: (id, payload) => api.post(`/broadcasts/${id}/chat`, payload),
  deleteBroadcastChat: (id, messageId) => api.del(`/broadcasts/${id}/chat/${messageId}`),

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

  listShows: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/shows${qs ? `?${qs}` : ''}`, { noCache: true });
  },
  getShowDetail: (id) => api.get(`/shows/${id}`, { noCache: true }),
  createShow: async (payload) => {
    const res = await api.post('/shows', payload);
    invalidateApiGetCache('/shows');
    return res;
  },
  updateShow: async (id, payload) => {
    const res = await api.patch(`/shows/${id}`, payload);
    invalidateApiGetCache('/shows');
    return res;
  },
  deleteShow: async (id) => {
    const res = await api.del(`/shows/${id}`);
    invalidateApiGetCache('/shows');
    return res;
  },
  createShowEpisode: async (showId, payload) => {
    const res = await api.post(`/shows/${showId}/episodes`, payload);
    invalidateApiGetCache('/shows');
    return res;
  },
  updateShowEpisode: async (episodeId, payload) => {
    const res = await api.patch(`/shows/episodes/${episodeId}`, payload);
    invalidateApiGetCache('/shows');
    return res;
  },
  deleteShowEpisode: async (episodeId) => {
    const res = await api.del(`/shows/episodes/${episodeId}`);
    invalidateApiGetCache('/shows');
    return res;
  },
  trackShowEpisodeView: (episodeId) => api.post(`/shows/episodes/${episodeId}/view`, {}),
  createShowPoll: async (showId, payload) => {
    const res = await api.post(`/shows/${showId}/polls`, payload);
    invalidateApiGetCache('/shows');
    return res;
  },
  updateShowPoll: async (pollId, payload) => {
    const res = await api.patch(`/shows/polls/${pollId}`, payload);
    invalidateApiGetCache('/shows');
    return res;
  },
  deleteShowPoll: async (pollId) => {
    const res = await api.del(`/shows/polls/${pollId}`);
    invalidateApiGetCache('/shows');
    return res;
  },
  voteShowPoll: async (pollId, optionId) => {
    const res = await api.post(`/shows/polls/${pollId}/vote`, { optionId });
    invalidateApiGetCache('/shows');
    return res;
  },

  listJobs: (params = {}) => {
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    const qs = new URLSearchParams(clean).toString();
    return api.get(`/jobs${qs ? `?${qs}` : ''}`, { noCache: true });
  },
  createJob: async (payload) => {
    const res = await api.post('/jobs', payload);
    invalidateApiGetCache('/jobs');
    return res;
  },
  updateJob: async (id, payload) => {
    const res = await api.patch(`/jobs/${id}`, payload);
    invalidateApiGetCache('/jobs');
    return res;
  },
  deleteJob: async (id) => {
    const res = await api.del(`/jobs/${id}`);
    invalidateApiGetCache('/jobs');
    return res;
  },
  trackJobView: (id) => api.post(`/jobs/${id}/view`, {}),

  listNotifications: () => api.get('/notifications'),
  markAllNotificationsRead: () => api.patch('/notifications/read-all', {})
};
