import { api } from './api';

export const constituencyService = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/constituencies${qs ? `?${qs}` : ''}`);
  },
  getByKey: (key) => api.get(`/constituencies/${encodeURIComponent(key)}`),
  create: (payload) => api.post('/constituencies', payload),
  update: (key, payload) => api.patch(`/constituencies/${encodeURIComponent(key)}`, payload),
  updateOptions: (key, options) =>
    api.put(`/constituencies/${encodeURIComponent(key)}/options`, { options }),
  resetOptions: (key) => api.post(`/constituencies/${encodeURIComponent(key)}/options/reset`, {})
};
