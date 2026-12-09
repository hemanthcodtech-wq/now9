export const ROUTES = Object.freeze({
  ROOT: '/',
  LOGIN: '/login',
  SPLASH: '/splash',
  HOME: '/home',
  SURVEY: '/survey',
  LIVE_DEBATES: '/live-debates',
  DEBATE_DETAIL: '/debate-detail',
  NEWS: '/news',
  SHORT_VIDEOS: '/short-videos',
  VIDEO_PLAYER: '/video-player',
  COMMON_PEOPLE: '/common-people',
  BOSS_OF_HOUSE: '/boss-of-house',
  ADMIN: '/admin',
  ADMIN_DASHBOARD: '/admin/dashboard',
  ADMIN_LIVE_BROADCAST: '/admin/live-broadcast',
  ADMIN_STREAM_RECORDINGS: '/admin/stream-recordings',
  ADMIN_CONSTITUTIONAL_SURVEYS: '/admin/constitutional-surveys',
  ADMIN_NEWS: '/admin/news',
  ADMIN_VIDEOS: '/admin/videos',
  ADMIN_POLLS: '/admin/polls',
  ADMIN_USERS: '/admin/users',
  ADMIN_REPORTS: '/admin/reports',
  ADMIN_BOSS_HOUSE: '/admin/boss-house',
  ADMIN_SETTINGS: '/admin/settings'
});

export const ADMIN_TAB_TO_ROUTE = Object.freeze({
  overview: ROUTES.ADMIN_DASHBOARD,
  'live-broadcast': ROUTES.ADMIN_LIVE_BROADCAST,
  'stream-recordings': ROUTES.ADMIN_STREAM_RECORDINGS,
  'constitutional-surveys': ROUTES.ADMIN_CONSTITUTIONAL_SURVEYS,
  news: ROUTES.ADMIN_NEWS,
  'live-debates': ROUTES.ADMIN_VIDEOS,
  surveys: ROUTES.ADMIN_POLLS,
  'customer-tasks': ROUTES.ADMIN_USERS,
  constituencies: ROUTES.ADMIN_REPORTS,
  'boss-house': ROUTES.ADMIN_BOSS_HOUSE,
  settings: ROUTES.ADMIN_SETTINGS
});

export function resolveAdminTabFromPath(pathname = '') {
  const clean = String(pathname).toLowerCase().replace(/\/+$/, '');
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
  news: ROUTES.NEWS,
  'short-videos': ROUTES.SHORT_VIDEOS,
  'video-player': ROUTES.VIDEO_PLAYER,
  'common-people': ROUTES.COMMON_PEOPLE,
  'big-boss': ROUTES.BOSS_OF_HOUSE,
  'bigg-boss': ROUTES.BOSS_OF_HOUSE,
  'area-specials': ROUTES.HOME,
  admin: ROUTES.ADMIN
});

export function resolveRouteFromScreenId(targetId) {
  if (!targetId) return ROUTES.HOME;
  if (String(targetId).startsWith('/')) return targetId;
  return SCREEN_TO_ROUTE[targetId] || ROUTES.HOME;
}
