import React, { createContext, useContext, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLocationTracker } from '../hooks/useLocationTracker';
import { useAuth } from '../hooks/useAuth';
import { prefetchCitizenCoreData } from '../hooks/useNow9Data';
import { useSocketSync } from '../hooks/useSocketSync';

const AppContext =
  globalThis.__NOW9_APP_CONTEXT__ ||
  (globalThis.__NOW9_APP_CONTEXT__ = createContext(null));

export function AppProvider({ children }) {
  const { pathname, hash, search } = useLocation();
  const isAdminRoute =
    pathname.startsWith('/admin') ||
    hash.toLowerCase().includes('admin') ||
    new URLSearchParams(search).get('admin') === 'true';

  const auth = useAuth();
  const locationTracker = useLocationTracker({ disabled: isAdminRoute });
  useSocketSync({ isAdmin: auth.isAdmin });
  const [selectedSurveyParty, setSelectedSurveyParty] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [userLanguage, setUserLanguage] = useState(() => {
    try {
      const saved = localStorage.getItem('now9_user_language_v1');
      return saved === 'en' || saved === 'te' || saved === 'all' ? saved : 'all';
    } catch {
      return 'all';
    }
  });

  const updateUserLanguage = (nextLang) => {
    const clean = nextLang === 'en' || nextLang === 'te' ? nextLang : 'all';
    setUserLanguage(clean);
    try {
      localStorage.setItem('now9_user_language_v1', clean);
      window.dispatchEvent(new CustomEvent('now9_language_changed', { detail: { language: clean } }));
    } catch {}
  };

  // Warm core citizen API caches in parallel on app boot for fast screen transitions
  useEffect(() => {
    if (!isAdminRoute) {
      prefetchCitizenCoreData();
    }
  }, [isAdminRoute]);

  const value = {
    ...auth,
    ...locationTracker,
    isAdminRoute,
    selectedSurveyParty,
    setSelectedSurveyParty,
    isFullscreen,
    setIsFullscreen,
    userLanguage,
    setUserLanguage: updateUserLanguage
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return ctx;
}
