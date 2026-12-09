// Central Store for Now9 Live Broadcast, Scheduled Streams & Recorded Sessions
// Connects Admin Studio <-> MongoDB /api/v1/broadcasts <-> Citizen Website
import { publicService } from '../services/publicService';
import { getSocketClient } from '../services/socketService';
import { getYouTubeThumbnailUrl } from '../utils/streamUtils';

export const NOW9_ACTIVE_BROADCAST_KEY = 'now9_active_broadcast_v2';
export const NOW9_SCHEDULED_BROADCASTS_KEY = 'now9_scheduled_broadcasts_v2';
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
  videoUrl: ''
};

function safeReadArray(key) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getActiveBroadcast() {
  if (typeof window === 'undefined') return DEFAULT_ACTIVE_BROADCAST;
  try {
    const raw = localStorage.getItem(NOW9_ACTIVE_BROADCAST_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_ACTIVE_BROADCAST;
  } catch {
    return DEFAULT_ACTIVE_BROADCAST;
  }
}

export function getScheduledBroadcasts() {
  return safeReadArray(NOW9_SCHEDULED_BROADCASTS_KEY);
}

export function getRecordedSessions() {
  return safeReadArray(NOW9_RECORDED_BROADCASTS_KEY);
}

function normalizeBroadcastItem(r) {
  if (!r) return null;
  const rawVideo = r.recordingUrl || r.videoUrl || '';
  const thumb = r.thumbnailUrl || r.thumbnail || getYouTubeThumbnailUrl(rawVideo) || '/assets/news_debate_studio.jpg';
  return {
    ...r,
    id: r.id || r._id,
    thumbnail: thumb,
    thumbnailUrl: thumb,
    videoUrl: r.videoUrl || '',
    recordingUrl: r.recordingUrl || rawVideo,
    date: r.endedAt || r.createdAt
      ? new Date(r.endedAt || r.createdAt).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
      : '',
    views: `${r.peakViewers || r.viewers || 0} views`
  };
}

function dispatchBroadcastEvent(type, detail = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(BROADCAST_EVENT, {
      detail: {
        type,
        activeBroadcast: getActiveBroadcast(),
        scheduledBroadcasts: getScheduledBroadcasts(),
        recordedSessions: getRecordedSessions(),
        ...detail
      }
    })
  );
}

export async function scheduleLiveBroadcast(payload) {
  const res = await publicService.scheduleBroadcast(payload);
  await syncBroadcastFromServer();
  return res?.data ? normalizeBroadcastItem(res.data) : null;
}

export async function updateLiveBroadcast(id, payload) {
  const res = await publicService.updateBroadcast(id, payload);
  await syncBroadcastFromServer();
  return res?.data ? normalizeBroadcastItem(res.data) : null;
}

export function startLiveBroadcast({
  scheduledId = undefined,
  title,
  language = 'en',
  subtitle = '',
  topic = 'Breaking News Debate',
  description = '',
  host = 'Now9 Prime Editor',
  constituency = 'Global (All Constituencies)',
  isGlobal = true,
  videoUrl = '',
  thumbnailUrl = '',
  castMode = '',
  visibilityMode = 'UNLISTED_WEBSITE',
  chatEnabled = true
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
    id: scheduledId || `live-${Date.now()}`,
    title: title?.trim() || '2026 ఎన్నికలు: ప్రజా తీర్పు & లైవ్ చర్చ',
    language: language === 'te' ? 'te' : 'en',
    subtitle: subtitle || 'Now9 ప్రత్యక్ష ప్రసారం',
    topic,
    description,
    host: host || 'Now9 Prime Editor',
    constituency,
    scope: 'All Users (AP & Telangana)',
    isGlobal,
    castMode: resolvedCastMode,
    visibilityMode,
    chatEnabled,
    startedAt: Date.now(),
    viewers: 1,
    thumbnail: resolvedThumb,
    thumbnailUrl: resolvedThumb,
    videoUrl: resolvedVideoUrl
  };

  try {
    localStorage.setItem(NOW9_ACTIVE_BROADCAST_KEY, JSON.stringify(activeData));
    dispatchBroadcastEvent('started', { activeBroadcast: activeData });
  } catch {}

  publicService
    .startBroadcast({
      scheduledId,
      title: activeData.title,
      language: activeData.language,
      subtitle: activeData.subtitle,
      topic,
      description,
      host: activeData.host,
      constituency: activeData.constituency,
      videoUrl: activeData.videoUrl,
      thumbnailUrl: activeData.thumbnail,
      castMode: resolvedCastMode,
      visibilityMode,
      chatEnabled,
      isGlobal
    })
    .then((res) => {
      if (res?.data?.activeBroadcast) {
        const normalized = normalizeBroadcastItem(res.data.activeBroadcast);
        localStorage.setItem(NOW9_ACTIVE_BROADCAST_KEY, JSON.stringify(normalized));
        dispatchBroadcastEvent('started', { activeBroadcast: normalized });
        syncBroadcastFromServer();
      }
    })
    .catch((err) => console.warn('[LiveBroadcast] Backend start sync failed:', err.message));

  return activeData;
}

export async function endLiveBroadcast(saveOptions = {}) {
  if (typeof window === 'undefined') return { isLive: false };
  const inactive = { isLive: false };
  try {
    localStorage.setItem(NOW9_ACTIVE_BROADCAST_KEY, JSON.stringify(inactive));
    dispatchBroadcastEvent('ended', { activeBroadcast: inactive });
  } catch {}

  try {
    await publicService.stopBroadcast(saveOptions);
    await syncBroadcastFromServer();
  } catch (err) {
    console.warn('[LiveBroadcast] Backend stop sync failed:', err.message);
  }

  return inactive;
}

export async function deleteRecordedSession(id) {
  if (typeof window === 'undefined') return [];
  const nextRecorded = getRecordedSessions().filter((s) => s.id !== id);
  const nextScheduled = getScheduledBroadcasts().filter((s) => s.id !== id);
  try {
    localStorage.setItem(NOW9_RECORDED_BROADCASTS_KEY, JSON.stringify(nextRecorded));
    localStorage.setItem(NOW9_SCHEDULED_BROADCASTS_KEY, JSON.stringify(nextScheduled));
    dispatchBroadcastEvent('deleted', { deletedId: id });
  } catch {}

  try {
    await publicService.deleteBroadcast(id);
    await syncBroadcastFromServer();
  } catch (err) {
    console.warn('[LiveBroadcast] Backend delete failed:', err.message);
  }
  return nextRecorded;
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
        const normalizedActive = ab.isLive ? normalizeBroadcastItem(ab) : { isLive: false };
        localStorage.setItem(NOW9_ACTIVE_BROADCAST_KEY, JSON.stringify(normalizedActive));
      }
      if (Array.isArray(payload.scheduledBroadcasts)) {
        const mappedScheduled = payload.scheduledBroadcasts.map(normalizeBroadcastItem);
        localStorage.setItem(NOW9_SCHEDULED_BROADCASTS_KEY, JSON.stringify(mappedScheduled));
      }
      if (Array.isArray(payload.recordedSessions)) {
        const mappedRecorded = payload.recordedSessions.map(normalizeBroadcastItem);
        localStorage.setItem(NOW9_RECORDED_BROADCASTS_KEY, JSON.stringify(mappedRecorded));
      }
      dispatchBroadcastEvent('synced');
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
      scheduledBroadcasts: getScheduledBroadcasts(),
      recordedSessions: getRecordedSessions()
    });
  };

  window.addEventListener(BROADCAST_EVENT, handler);
  window.addEventListener('storage', handler);
  syncBroadcastFromServer();

  const socket = getSocketClient();
  const onSocketBroadcastUpdate = () => syncBroadcastFromServer();
  socket?.on('broadcast:updated', onSocketBroadcastUpdate);

  const pollTimer = setInterval(syncBroadcastFromServer, 12000);
  return () => {
    clearInterval(pollTimer);
    socket?.off('broadcast:updated', onSocketBroadcastUpdate);
    window.removeEventListener(BROADCAST_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
