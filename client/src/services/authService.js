import { api, setStoredAuth, clearStoredAuth, getStoredAuth } from './api';

export const authService = {
  getCurrentSession: () => getStoredAuth(),

  async register(payload) {
    const res = await api.post('/auth/register', payload);
    if (res.data?.accessToken) setStoredAuth(res.data);
    return res.data;
  },

  async login(payload) {
    const res = await api.post('/auth/login', payload);
    if (res.data?.accessToken) setStoredAuth(res.data);
    return res.data;
  },

  async adminLogin(payload) {
    const res = await api.post('/auth/admin/login', payload);
    if (res.data?.accessToken) setStoredAuth(res.data);
    return res.data;
  },

  async getAuthConfig() {
    const res = await api.get('/auth/config');
    return res.data;
  },

  async googleAuth(payload) {
    const res = await api.post('/auth/google', payload);
    if (res.data?.accessToken) setStoredAuth(res.data);
    return res.data;
  },

  async forgotPassword(email) {
    return api.post('/auth/forgot-password', { email });
  },

  async sendOtp(mobileNumber) {
    const res = await api.post('/auth/otp/send', { mobileNumber });
    return res.data;
  },

  async verifyOtp({ mobileNumber, otp, fullName, location }) {
    const res = await api.post('/auth/otp/verify', { mobileNumber, otp, fullName, location });
    if (res.data?.accessToken) setStoredAuth(res.data);
    return res.data;
  },

  async logout() {
    const { refreshToken } = getStoredAuth();
    try {
      await api.post('/auth/logout', { refreshToken });
    } finally {
      clearStoredAuth();
    }
  },

  async getMe() {
    const res = await api.get('/auth/me');
    return res.data?.user;
  }
};
