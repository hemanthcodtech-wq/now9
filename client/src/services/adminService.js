import { api } from './api';

export const adminService = {
  getDashboard: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/dashboard${qs ? `?${qs}` : ''}`);
  },
  getAnalytics: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/analytics${qs ? `?${qs}` : ''}`);
  },
  listUsers: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/users${qs ? `?${qs}` : ''}`);
  },
  updateUserStatus: (userId, accountStatus) =>
    api.patch(`/admin/users/${userId}/status`, { accountStatus }),
  updateUserRole: (userId, role) => api.patch(`/admin/users/${userId}/role`, { role }),
  revokeUserSessions: (userId) => api.post(`/admin/users/${userId}/revoke-sessions`, {}),
  listActivity: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/activity${qs ? `?${qs}` : ''}`);
  },
  clearActivity: () => api.del('/admin/activity'),
  listPolls: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/polls${qs ? `?${qs}` : ''}`);
  },
  listSurveys: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/surveys${qs ? `?${qs}` : ''}`);
  },
  listResponses: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/responses${qs ? `?${qs}` : ''}`);
  },
  listVotes: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/votes${qs ? `?${qs}` : ''}`);
  },
  getSettings: () => api.get('/admin/settings'),
  updateSettings: (payload) => api.patch('/admin/settings', payload),
  getSmtpStatus: () => api.get('/admin/smtp/status'),
  sendTestEmail: (to) => api.post('/admin/smtp/test', to ? { to } : {}),
  listAuditLogs: () => api.get('/admin/audit-logs'),
  exportReport: (format = 'csv', type = 'ballots') =>
    api.get(`/admin/export?format=${format}&type=${type}`, { rawResponse: true })
};
