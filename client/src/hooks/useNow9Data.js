import { useFetch, prefetchData } from './useFetch';
import { publicService } from '../services/publicService';
import { surveyService, pollService } from '../services/surveyService';
import { adminService } from '../services/adminService';

export function useHomeData(options = {}) {
  return useFetch('now9:public:home', () => publicService.getHome().then((r) => r.data), {
    staleTime: 30000,
    ...options
  });
}

export function useSurveys(params = {}, options = {}) {
  const qs = new URLSearchParams(params).toString();
  return useFetch(`now9:surveys:${qs}`, () => surveyService.list(params), {
    staleTime: 25000,
    ...options
  });
}

export function usePolls(params = {}, options = {}) {
  const qs = new URLSearchParams(params).toString();
  return useFetch(`now9:polls:${qs}`, () => pollService.list(params), {
    staleTime: 20000,
    ...options
  });
}

export function useNewsFeed(params = {}, options = {}) {
  const qs = new URLSearchParams(params).toString();
  return useFetch(`now9:news:${qs}`, () => publicService.listNews(params), {
    staleTime: 20000,
    ...options
  });
}

export function useBroadcasts(options = {}) {
  return useFetch('now9:broadcasts', () => publicService.listBroadcasts().then((r) => r.data), {
    staleTime: 10000,
    refetchInterval: 15000,
    ...options
  });
}

export function useVideoReels(params = {}, options = {}) {
  const qs = new URLSearchParams(params).toString();
  return useFetch(`now9:videos:${qs}`, () => publicService.listVideos(params), {
    staleTime: 20000,
    ...options
  });
}

export function useBossContestants(options = {}) {
  return useFetch(
    'now9:boss:contestants',
    () => publicService.listBossContestants().then((r) => r.data?.contestants || []),
    {
      staleTime: 12000,
      refetchInterval: 15000,
      ...options
    }
  );
}

export function useAdminDashboard(enabled = true, options = {}) {
  return useFetch('now9:admin:dashboard', () => adminService.getDashboard().then((r) => r.data), {
    enabled,
    staleTime: 10000,
    ...options
  });
}

export function prefetchCitizenCoreData() {
  prefetchData('now9:public:home', () => publicService.getHome().then((r) => r.data), 30000).catch(() => {});
  prefetchData('now9:broadcasts', () => publicService.listBroadcasts().then((r) => r.data), 15000).catch(() => {});
  prefetchData('now9:news:', () => publicService.listNews({ limit: 50 }), 20000).catch(() => {});
  prefetchData('now9:boss:contestants', () => publicService.listBossContestants().then((r) => r.data?.contestants || []), 15000).catch(() => {});
}
