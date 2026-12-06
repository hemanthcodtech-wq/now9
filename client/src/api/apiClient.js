import { api, API_BASE_URL } from '../services/api';

export { API_BASE_URL };

export const apiClient = {
  get: (path) => api.get(path),
  post: (path, body) => api.post(path, body),
  put: (path, body) => api.put(path, body),
  patch: (path, body) => api.patch(path, body),
  del: (path) => api.del(path)
};
