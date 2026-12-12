export const ROUTES = Object.freeze({
  ROOT: '/',
  LOGIN: '/login',
  SPLASH: '/splash',
  HOME: '/home',
  SURVEY: '/survey',
  LIVE_DEBATES: '/live-debates',
  DEBATE_DETAIL: '/debate-detail',
  JOBS: '/jobs',
  NEWS: '/jobs',
  SHORT_VIDEOS: '/short-videos',
  VIDEO_PLAYER: '/video-player',
  COMMON_PEOPLE: '/common-people',
  SHOWS: '/shows',
  BOSS_OF_HOUSE: '/shows',
  ADMIN: '/admin',
  ADMIN_DASHBOARD: '/admin/dashboard',
  ADMIN_LIVE_BROADCAST: '/admin/live-broadcast',
  ADMIN_STREAM_RECORDINGS: '/admin/stream-recordings',
  ADMIN_CONSTITUTIONAL_SURVEYS: '/admin/constitutional-surveys',
  ADMIN_JOBS: '/admin/jobs',
  ADMIN_NEWS: '/admin/jobs',
  ADMIN_VIDEOS: '/admin/videos',
  ADMIN_POLLS: '/admin/polls',
  ADMIN_USERS: '/admin/users',
  ADMIN_REPORTS: '/admin/reports',
  ADMIN_SHOWS: '/admin/shows',
  ADMIN_BOSS_HOUSE: '/admin/shows',
  ADMIN_SETTINGS: '/admin/settings'
});

export const ADMIN_TAB_TO_ROUTE = Object.freeze({
  overview: ROUTES.ADMIN_DASHBOARD,
  'live-broadcast': ROUTES.ADMIN_LIVE_BROADCAST,
  'stream-recordings': ROUTES.ADMIN_STREAM_RECORDINGS,
  'constitutional-surveys': ROUTES.ADMIN_CONSTITUTIONAL_SURVEYS,
  jobs: ROUTES.ADMIN_JOBS,
  'live-debates': ROUTES.ADMIN_VIDEOS,
  surveys: ROUTES.ADMIN_POLLS,
  'customer-tasks': ROUTES.ADMIN_USERS,
  constituencies: ROUTES.ADMIN_REPORTS,
  shows: ROUTES.ADMIN_SHOWS,
  'boss-house': ROUTES.ADMIN_SHOWS,
  settings: ROUTES.ADMIN_SETTINGS
});

export function resolveAdminTabFromPath(pathname = '') {
  const clean = String(pathname).toLowerCase().replace(/\/+$/, '');
  if (clean === '/admin/news' || clean.startsWith('/admin/news/')) {
    return 'jobs';
  }
  const entry = Object.entries(ADMIN_TAB_TO_ROUTE).find(([, route]) => clean === route || clean.startsWith(`${route}/`));
  return entry ? entry[0] : 'overview';
}

export const SCREEN_TO_ROUTE = Object.freeze({
  login: ROUTES.LOGIN,
  splash: ROUTES.SPLASH,
  home: ROUTES.HOME,
  survey: ROUTES.SURVEY,
  'live-debates': ROUTES.LIVE_DEBATES,
  'debate-detail': ROUTES.DEBATE_DETAIL,
  jobs: ROUTES.JOBS,
  news: ROUTES.JOBS,
  'short-videos': ROUTES.SHORT_VIDEOS,
  'video-player': ROUTES.VIDEO_PLAYER,
  'common-people': ROUTES.COMMON_PEOPLE,
  shows: ROUTES.SHOWS,
  'big-boss': ROUTES.SHOWS,
  'bigg-boss': ROUTES.SHOWS,
  'area-specials': ROUTES.HOME,
  admin: ROUTES.ADMIN
});

export function resolveRouteFromScreenId(targetId) {
  if (!targetId) return ROUTES.HOME;
  if (String(targetId).startsWith('/')) return targetId;
  return SCREEN_TO_ROUTE[targetId] || ROUTES.HOME;
}
