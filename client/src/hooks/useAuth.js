import { useState, useEffect, useCallback } from 'react';
import { getStoredAuth } from '../services/api';
import { authService } from '../services/authService';

export function useAuth() {
  const [session, setSession] = useState(() => getStoredAuth());

  useEffect(() => {
    const handleAuthChange = () => {
      setSession(getStoredAuth());
    };
    window.addEventListener('now9_auth_changed', handleAuthChange);
    window.addEventListener('storage', handleAuthChange);
    return () => {
      window.removeEventListener('now9_auth_changed', handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
    };
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setSession(getStoredAuth());
  }, []);

  const user = session?.user || null;
  const isAuthenticated = Boolean(session?.accessToken && user);
  const isAdmin = Boolean(user && ['ADMIN', 'SUPER_ADMIN'].includes(user.role));

  return {
    user,
    accessToken: session?.accessToken || null,
    isAuthenticated,
    isAdmin,
    login: authService.login,
    adminLogin: authService.adminLogin,
    register: authService.register,
    sendOtp: authService.sendOtp,
    verifyOtp: authService.verifyOtp,
    logout
  };
}
