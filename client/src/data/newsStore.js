// Central News Store for NowNine
// Synchronizes Admin News Publisher <-> MongoDB /api/v1/news <-> Citizen Mobile News Feed
import { publicService } from '../services/publicService';

export const NEWS_STORAGE_KEY = 'now9_published_news_v1';
export const NEWS_EVENT = 'now9_news_updated';

export const INITIAL_NEWS_ITEMS = [
  {
    id: 1,
    tag: 'Breaking',
    tagColor: 'bg-red-500/20 text-red-400 border-red-500/30',
    title: '2026 తెలంగాణ ఎన్నికల కార్యాచరణ: పార్టీల ముమ్మర సన్నాహాలు',
    summary: 'రాష్ట్రవ్యాప్తంగా రాజకీయ సమీకరణాలు వేడెక్కాయి. అన్ని ప్రధాన పార్టీలు క్షేత్రస్థాయిలో ప్రచారానికి రంగం సిద్ధం చేస్తున్నాయి.',
    time: '12m ago',
    reads: '0 readers',
    category: 'Elections 2026',
    source: 'NowNine Political Desk',
    img: '/assets/news_debate_studio.jpg',
    isLive: true
  }
];

export function getPublishedNews() {
  if (typeof window === 'undefined') return INITIAL_NEWS_ITEMS;
  try {
    const raw = localStorage.getItem(NEWS_STORAGE_KEY);
    if (!raw) return INITIAL_NEWS_ITEMS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_NEWS_ITEMS;
  } catch {
    return INITIAL_NEWS_ITEMS;
  }
}

export function publishNewsItem({ title, language = 'en', category = 'Mahabubnagar', summary = '', content = '', img = '' }) {
  if (typeof window === 'undefined') return null;
  const current = getPublishedNews();
  const resolvedLang = language === 'te' ? 'te' : 'en';

  const tagColors = {
    Breaking: 'bg-red-500/20 text-red-400 border-red-500/30',
    Mahabubnagar: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
    Hyderabad: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    Telangana: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    'Andhra Pradesh': 'bg-sky-500/20 text-sky-400 border-sky-500/30',
    'Elections 2026': 'bg-rose-500/20 text-rose-300 border-rose-500/30'
  };

  const newItem = {
    id: Date.now(),
    tag: category === 'Elections 2026' ? 'Breaking' : category,
    tagColor: tagColors[category] || 'bg-amber-500/20 text-amber-300 border-amber-400/30',
    title: title.trim(),
    language: resolvedLang,
    summary:
      summary.trim() ||
      (resolvedLang === 'te'
        ? `${category} పరిధిలో తాజా విశేషాలు మరియు ప్రభుత్వ నిర్ణయాల ప్రత్యక్ష నివేదిక.`
        : `${category} latest update and citizen report.`),
    content:
      content.trim() ||
      summary.trim() ||
      (resolvedLang === 'te'
        ? `${category} పరిధిలో తాజా విశేషాలు మరియు ప్రభుత్వ నిర్ణయాల ప్రత్యక్ష నివేదిక.`
        : `${category} latest update and citizen report.`),
    time: 'Just now',
    reads: '0 readers',
    category,
    source: 'NowNine Live Wire',
    img: String(img || '').trim() || '/assets/news_debate_studio.jpg',
    isLive: true
  };

  const updated = [newItem, ...current];
  try {
    localStorage.setItem(NEWS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(NEWS_EVENT, { detail: { type: 'added', item: newItem, list: updated } }));
  } catch {}

  publicService
    .publishNews({
      title: newItem.title,
      language: newItem.language,
      category: newItem.category,
      summary: newItem.summary,
      content: newItem.content,
      district: newItem.category,
      state: 'Telangana',
      weight: newItem.tag === 'Breaking' ? 95 : 60,
      isBreaking: newItem.tag === 'Breaking',
      thumbnailUrl: newItem.img,
      tag: newItem.tag,
      source: newItem.source
    })
    .then(() => syncNewsFromServer())
    .catch((err) => console.warn('[NewsStore] Server publish failed:', err.message));

  return newItem;
}

export function deleteNewsItem(id) {
  if (typeof window === 'undefined') return;
  const updated = getPublishedNews().filter((item) => item.id !== id);
  try {
    localStorage.setItem(NEWS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(NEWS_EVENT, { detail: { type: 'deleted', id, list: updated } }));
  } catch {}
  publicService.deleteNews(id).catch((err) => console.warn('[NewsStore] Server delete failed:', err.message));
  return updated;
}

export async function updateNewsItem(id, updates) {
  if (typeof window === 'undefined' || !id) return null;
  const updated = getPublishedNews().map((item) => {
    if (String(item.id) !== String(id)) return item;
    const nextCategory = updates.category || item.category;
    return {
      ...item,
      ...updates,
      category: nextCategory,
      tag: updates.tag || (nextCategory === 'Elections 2026' ? 'Breaking' : nextCategory),
      img: updates.img !== undefined ? (updates.img || '/assets/news_debate_studio.jpg') : item.img
    };
  });
  try {
    localStorage.setItem(NEWS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(NEWS_EVENT, { detail: { type: 'updated', id, list: updated } }));
  } catch {}
  try {
    const res = await publicService.updateNews(id, {
      ...(updates.title !== undefined ? { title: updates.title } : {}),
      ...(updates.language !== undefined ? { language: updates.language } : {}),
      ...(updates.category !== undefined ? { category: updates.category, district: updates.category } : {}),
      ...(updates.summary !== undefined ? { summary: updates.summary } : {}),
      ...(updates.content !== undefined ? { content: updates.content } : {}),
      ...(updates.img !== undefined ? { thumbnailUrl: updates.img || '/assets/news_debate_studio.jpg' } : {})
    });
    await syncNewsFromServer();
    return res?.data || null;
  } catch (err) {
    console.warn('[NewsStore] Server update failed:', err.message);
    return null;
  }
}

export async function syncNewsFromServer() {
  if (typeof window === 'undefined') return null;
  try {
    const res = await publicService.listNews({ limit: 50 });
    if (res?.success && Array.isArray(res.data)) {
      const serverNews = res.data.map((item) => ({
        id: item._id || item.id,
        tag: item.tag || (item.isBreaking ? 'Breaking' : item.category || 'News'),
        tagColor:
          item.tagColor ||
          (item.isBreaking
            ? 'bg-red-500/20 text-red-400 border-red-500/30'
            : 'bg-amber-500/20 text-amber-300 border-amber-400/30'),
        title: item.title,
        language: item.language || 'en',
        summary: item.summary || item.content || '',
        content: item.content || item.summary || '',
        district: item.district || '',
        state: item.state || '',
        time: item.createdAt ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently',
        reads: `${item.views || 0} readers`,
        views: item.views || 0,
        category: item.category || 'Telangana',
        source: item.source || 'NowNine Live Wire',
        img: item.thumbnailUrl || '/assets/news_debate_studio.jpg',
        isLive: item.isLive !== false
      }));
      localStorage.setItem(NEWS_STORAGE_KEY, JSON.stringify(serverNews));
      window.dispatchEvent(new CustomEvent(NEWS_EVENT, { detail: { type: 'synced', list: serverNews } }));
      return serverNews;
    }
  } catch (e) {
    console.warn('[NewsStore] Server sync failed:', e.message);
  }
  return null;
}

export function subscribeNews(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback(getPublishedNews());
  window.addEventListener(NEWS_EVENT, handler);
  window.addEventListener('storage', handler);
  syncNewsFromServer();
  const pollTimer = setInterval(syncNewsFromServer, 12000);
  return () => {
    clearInterval(pollTimer);
    window.removeEventListener(NEWS_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
