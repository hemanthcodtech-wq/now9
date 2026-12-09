// Common Talks Video Store - Instagram-style Citizen Video Opinions
// Connects to MongoDB /api/v1/videos & AWS S3 via backend media upload
import { recordCustomerActivity } from './customerActivityStore';
import { publicService } from '../services/publicService';
import { getYouTubeThumbnailUrl } from '../utils/streamUtils';

export const COMMON_TALKS_STORAGE_KEY = 'now9_common_talks_videos_v3';
export const COMMON_TALKS_CHANGED_EVENT = 'now9_common_talks_changed';
export const SELECTED_SHORT_VIDEO_KEY = 'now9_selected_short_video_id_v1';

export function setSelectedShortVideoId(videoId) {
  if (typeof window === 'undefined' || !videoId) return;
  try {
    sessionStorage.setItem(SELECTED_SHORT_VIDEO_KEY, String(videoId));
  } catch {}
}

export function getSelectedShortVideoId() {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(SELECTED_SHORT_VIDEO_KEY);
  } catch {
    return null;
  }
}

export const INITIAL_COMMON_TALKS_VIDEOS = [];

export function getCommonTalksVideos() {
  if (typeof window === 'undefined') return INITIAL_COMMON_TALKS_VIDEOS;
  try {
    const raw = localStorage.getItem(COMMON_TALKS_STORAGE_KEY);
    if (!raw) return INITIAL_COMMON_TALKS_VIDEOS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_COMMON_TALKS_VIDEOS;
  } catch {
    return INITIAL_COMMON_TALKS_VIDEOS;
  }
}

export function uploadCommonTalksVideo(videoData) {
  if (typeof window === 'undefined') return videoData;
  const current = getCommonTalksVideos();
  const newPost = {
    id: `ct-user-${Date.now()}`,
    title: videoData.title?.trim() || 'Citizen Video Opinion',
    caption: videoData.caption?.trim() || videoData.title?.trim() || 'Shared via Now9 Common Talks',
    language: videoData.language === 'te' ? 'te' : 'en',
    author: videoData.author?.trim() || 'Citizen Voice',
    authorHandle: videoData.authorHandle?.trim() || `@${(videoData.author || 'citizen').toLowerCase().replace(/\s+/g, '_')}`,
    role: videoData.role || 'Citizen Voice',
    category: videoData.category || 'Public',
    topic: videoData.topic || '💬 Public Opinion',
    location: videoData.location || 'Telangana & Andhra Pradesh',
    district: videoData.district || 'Hyderabad',
    time: 'Just now',
    duration: videoData.duration || '0:45',
    likes: 0,
    views: '0',
    videoUrl: videoData.videoUrl || 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4',
    thumbnail: videoData.thumbnail || '/assets/news_debate_studio.jpg',
    avatarBg: 'bg-gradient-to-tr from-amber-500 to-rose-500',
    isUserUpload: true,
    comments: []
  };

  const updated = [newPost, ...current];
  try {
    localStorage.setItem(COMMON_TALKS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(COMMON_TALKS_CHANGED_EVENT, { detail: { type: 'uploaded', video: newPost } }));
    recordCustomerActivity({
      type: 'community',
      title: 'Uploaded Common Talks Video (Reel)',
      detail: `Citizen posted video: "${newPost.title}" (${newPost.location})`,
      location: newPost.location,
      icon: '📹',
      badgeColor: 'rose',
      badgeText: 'Common Talks Video'
    });
  } catch {}

  publicService
    .createVideo({
      title: newPost.title,
      caption: newPost.caption,
      language: newPost.language,
      videoUrl: newPost.videoUrl,
      thumbnailUrl: newPost.thumbnail,
      authorName: newPost.author,
      authorHandle: newPost.authorHandle,
      category: newPost.category,
      district: newPost.district,
      state: 'Telangana',
      duration: newPost.duration,
      role: newPost.role,
      topic: newPost.topic,
      location: newPost.location
    })
    .then(() => syncCommonTalksFromServer())
    .catch((err) => console.warn('[CommonTalksStore] Server video sync failed:', err.message));

  return newPost;
}

export function likeCommonTalksVideo(videoId) {
  if (typeof window === 'undefined') return;
  const updated = getCommonTalksVideos().map((item) => {
    if (item.id === videoId) {
      const liked = !item.hasUserLiked;
      return { ...item, likes: liked ? item.likes + 1 : Math.max(0, item.likes - 1), hasUserLiked: liked };
    }
    return item;
  });
  try {
    localStorage.setItem(COMMON_TALKS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(COMMON_TALKS_CHANGED_EVENT, { detail: { type: 'liked', videoId } }));
  } catch {}
  publicService.likeVideo(videoId).catch(() => {});
}

export function addCommentToCommonTalksVideo(videoId, commentText, authorName = 'You') {
  if (typeof window === 'undefined' || !commentText?.trim()) return;
  const updated = getCommonTalksVideos().map((item) => {
    if (item.id === videoId) {
      return {
        ...item,
        comments: [...(item.comments || []), { id: Date.now(), user: authorName, text: commentText.trim(), time: 'Just now' }]
      };
    }
    return item;
  });
  try {
    localStorage.setItem(COMMON_TALKS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(COMMON_TALKS_CHANGED_EVENT, { detail: { type: 'commented', videoId } }));
  } catch {}
  publicService.commentVideo(videoId, { authorName, content: commentText.trim() }).catch(() => {});
}

export function deleteCommonTalksVideo(videoId) {
  if (typeof window === 'undefined') return;
  const updated = getCommonTalksVideos().filter((item) => item.id !== videoId);
  try {
    localStorage.setItem(COMMON_TALKS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(COMMON_TALKS_CHANGED_EVENT, { detail: { type: 'deleted', videoId } }));
  } catch {}
  publicService.deleteVideo(videoId).catch(() => {});
}

export async function syncCommonTalksFromServer() {
  if (typeof window === 'undefined') return null;
  try {
    const res = await publicService.listVideos({ limit: 50 });
    if (res?.success && Array.isArray(res.data)) {
      const serverVideos = res.data.map((v) => ({
        id: v.id || v._id,
        dbId: v._id,
        title: v.title,
        caption: v.caption || v.title,
        language: v.language || 'en',
        author: v.authorName || 'Citizen Voice',
        authorHandle: v.authorHandle || '@citizen',
        role: v.role || 'Citizen',
        category: v.category || 'General',
        topic: v.topic || '💬 Public Opinion',
        location: v.location || v.district || 'Telangana',
        district: v.district || 'Hyderabad',
        time: v.createdAt ? new Date(v.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently',
        duration: v.duration || '0:45',
        likes: v.likes || 0,
        views: `${v.views || 0} views`,
        videoUrl: v.videoUrl,
        thumbnail: v.thumbnailUrl || getYouTubeThumbnailUrl(v.videoUrl) || '/assets/news_debate_studio.jpg',
        avatarBg: v.avatarBg || 'bg-gradient-to-tr from-amber-500 to-rose-500',
        isUserUpload: v.isUserUpload !== false,
        comments: v.comments || []
      }));
      localStorage.setItem(COMMON_TALKS_STORAGE_KEY, JSON.stringify(serverVideos));
      window.dispatchEvent(new CustomEvent(COMMON_TALKS_CHANGED_EVENT, { detail: { type: 'synced', list: serverVideos } }));
      return serverVideos;
    }
  } catch (e) {
    console.warn('[CommonTalksStore] Server sync failed:', e.message);
  }
  return null;
}

export function subscribeCommonTalksVideos(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback(getCommonTalksVideos());
  window.addEventListener(COMMON_TALKS_CHANGED_EVENT, handler);
  window.addEventListener('storage', handler);
  syncCommonTalksFromServer();
  const pollTimer = setInterval(syncCommonTalksFromServer, 10000);
  return () => {
    clearInterval(pollTimer);
    window.removeEventListener(COMMON_TALKS_CHANGED_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
