// Central Store for Now9 Live Broadcast & Recorded Sessions
// Connects Admin Studio <-> MongoDB /api/v1/broadcasts <-> Citizen Website
import { publicService } from '../services/publicService';
import { getYouTubeThumbnailUrl } from '../utils/streamUtils';

export const NOW9_ACTIVE_BROADCAST_KEY = 'now9_active_broadcast_v2';
export const NOW9_RECORDED_BROADCASTS_KEY = 'now9_recorded_broadcasts_v2';
export const BROADCAST_EVENT = 'now9_broadcast_changed';
export const NOW9_SELECTED_DEBATE_KEY = 'now9_selected_debate_v1';

export const DEFAULT_ACTIVE_BROADCAST = {
  isLive: false,
  id: 'live-now9-prime-2026',
  title: '2026 ఎన్నికలు: ప్రజా తీర్పు & లైవ్ చర్చ',
  subtitle: 'Now9 ప్రత్యక్ష ప్రసారం • AP & తెలంగాణ నియోజకవర్గాల లైవ్ ప్రజాభిప్రాయం',
  host: 'Now9 Prime Editor & Senior Analysts',
  constituency: 'Global (All Constituencies)',
  scope: 'All Users (AP & Telangana)',
  isGlobal: true,
  startedAt: Date.now(),
  viewers: 0,
  views: '0 watching',
  thumbnail: '/assets/news_debate_studio.jpg',
  videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4'
};

export const DEFAULT_RECORDED_SESSIONS = [];

export function getActiveBroadcast() {
  if (typeof window === 'undefined') return DEFAULT_ACTIVE_BROADCAST;
  try {
    const raw = localStorage.getItem(NOW9_ACTIVE_BROADCAST_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_ACTIVE_BROADCAST;
  } catch {
    return DEFAULT_ACTIVE_BROADCAST;
  }
}

export function getRecordedSessions() {
  if (typeof window === 'undefined') return DEFAULT_RECORDED_SESSIONS;
  try {
    const raw = localStorage.getItem(NOW9_RECORDED_BROADCASTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function startLiveBroadcast({
  title,
  host = 'Now9 Prime Editor',
  constituency = 'Global (All Constituencies)',
  isGlobal = true,
  videoUrl = '',
  thumbnailUrl = '',
  castMode = ''
}) {
  if (typeof window === 'undefined') return;
  const trimmedUrl = String(videoUrl || '').trim();
  const isYt = Boolean(getYouTubeThumbnailUrl(trimmedUrl) || /(?:youtube\.com|youtu\.be)/i.test(trimmedUrl));
  const resolvedCastMode = castMode || (isYt ? 'YOUTUBE' : trimmedUrl ? 'MP4' : 'IN_APP_LIVE');
  const resolvedVideoUrl =
    resolvedCastMode === 'IN_APP_LIVE'
      ? ''
      : trimmedUrl || 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4';
  const ytThumb = getYouTubeThumbnailUrl(resolvedVideoUrl);
  const resolvedThumb = String(thumbnailUrl || '').trim() || ytThumb || '/assets/news_debate_studio.jpg';

  const activeData = {
    isLive: true,
    id: `live-${Date.now()}`,
    title: title?.trim() || '2026 ఎన్నికలు: ప్రజా తీర్పు & లైవ్ చర్చ',
    host: host || 'Now9 Prime Editor',
    constituency,
    scope: 'All Users (AP & Telangana)',
    isGlobal,
    castMode: resolvedCastMode,
    startedAt: Date.now(),
    viewers: 1,
    thumbnail: resolvedThumb,
    videoUrl: resolvedVideoUrl
  };

  try {
    localStorage.setItem(NOW9_ACTIVE_BROADCAST_KEY, JSON.stringify(activeData));
    window.dispatchEvent(new CustomEvent(BROADCAST_EVENT, { detail: { type: 'started', activeBroadcast: activeData } }));
  } catch {}

  publicService
    .startBroadcast({
      title: activeData.title,
      host: activeData.host,
      constituency: activeData.constituency,
      videoUrl: activeData.videoUrl,
      thumbnailUrl: activeData.thumbnail,
      castMode: resolvedCastMode,
      isGlobal
    })
    .then((res) => {
      if (res?.data?.activeBroadcast) {
        const srv = res.data.activeBroadcast;
        const normalized = {
          ...srv,
          id: srv.id || srv._id,
          thumbnail: srv.thumbnailUrl || srv.thumbnail || resolvedThumb
        };
        localStorage.setItem(NOW9_ACTIVE_BROADCAST_KEY, JSON.stringify(normalized));
        window.dispatchEvent(
          new CustomEvent(BROADCAST_EVENT, { detail: { type: 'started', activeBroadcast: normalized } })
        );
      }
    })
    .catch((err) => console.warn('[LiveBroadcast] Backend start sync failed:', err.message));

  return activeData;
}

export function endLiveBroadcast() {
  if (typeof window === 'undefined') return;
  const inactive = { isLive: false };
  try {
    localStorage.setItem(NOW9_ACTIVE_BROADCAST_KEY, JSON.stringify(inactive));
    window.dispatchEvent(new CustomEvent(BROADCAST_EVENT, { detail: { type: 'ended', activeBroadcast: inactive } }));
  } catch {}

  publicService
    .stopBroadcast()
    .then(() => syncBroadcastFromServer())
    .catch((err) => console.warn('[LiveBroadcast] Backend stop sync failed:', err.message));

  return inactive;
}

export function deleteRecordedSession(id) {
  if (typeof window === 'undefined') return;
  const updated = getRecordedSessions().filter((s) => s.id !== id);
  try {
    localStorage.setItem(NOW9_RECORDED_BROADCASTS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(BROADCAST_EVENT, { detail: { type: 'deleted', deletedId: id } }));
  } catch {}
  publicService.deleteBroadcast(id).catch((err) => console.warn('[LiveBroadcast] Backend delete failed:', err.message));
  return updated;
}

export function setSelectedDebate(debate) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NOW9_SELECTED_DEBATE_KEY, JSON.stringify(debate));
    window.dispatchEvent(new CustomEvent('now9_selected_debate_changed', { detail: debate }));
  } catch {}
}

export function getSelectedDebate() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(NOW9_SELECTED_DEBATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function syncBroadcastFromServer() {
  if (typeof window === 'undefined') return null;
  try {
    const res = await publicService.listBroadcasts();
    const payload = res?.data;
    if (res?.success && payload) {
      if (payload.activeBroadcast) {
        const ab = payload.activeBroadcast;
        const normalizedActive = ab.isLive
          ? {
              ...ab,
              id: ab.id || ab._id,
              castMode: ab.castMode || (getYouTubeThumbnailUrl(ab.videoUrl) ? 'YOUTUBE' : ab.videoUrl ? 'MP4' : 'IN_APP_LIVE'),
              thumbnail: ab.thumbnailUrl || ab.thumbnail || getYouTubeThumbnailUrl(ab.videoUrl) || '/assets/news_debate_studio.jpg'
            }
          : ab;
        localStorage.setItem(NOW9_ACTIVE_BROADCAST_KEY, JSON.stringify(normalizedActive));
      }
      if (Array.isArray(payload.recordedSessions)) {
        const mapped = payload.recordedSessions.map((r) => ({
          id: r.id || r._id,
          title: r.title,
          host: r.host,
          constituency: r.constituency,
          date: r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '',
          duration: r.duration || '00:00',
          views: `${r.viewers || 0} views`,
          thumbnail: r.thumbnailUrl || '/assets/news_debate_studio.jpg',
          videoUrl: r.videoUrl
        }));
        localStorage.setItem(NOW9_RECORDED_BROADCASTS_KEY, JSON.stringify(mapped));
      }
      window.dispatchEvent(
        new CustomEvent(BROADCAST_EVENT, {
          detail: {
            type: 'synced',
            activeBroadcast: getActiveBroadcast(),
            recordedSessions: getRecordedSessions()
          }
        })
      );
      return payload;
    }
  } catch (err) {
    console.warn('[LiveBroadcast] Server sync failed:', err.message);
  }
  return null;
}

export function subscribeBroadcast(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => {
    callback({
      activeBroadcast: getActiveBroadcast(),
      recordedSessions: getRecordedSessions()
    });
  };
  window.addEventListener(BROADCAST_EVENT, handler);
  window.addEventListener('storage', handler);
  syncBroadcastFromServer();
  const pollTimer = setInterval(syncBroadcastFromServer, 10000);
  return () => {
    clearInterval(pollTimer);
    window.removeEventListener(BROADCAST_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
