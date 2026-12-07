// Central Store for Boss of House / Bigg Boss Telugu Housemates
// Connects Admin Housemates Manager <-> MongoDB /api/v1/boss <-> Citizen Mobile Voting
import { recordCustomerActivity } from './customerActivityStore';
import { publicService } from '../services/publicService';

export const BOSS_STORAGE_KEY = 'now9_boss_housemates_v1';
export const BOSS_STATE_KEY = 'now9_boss_full_state_v1';
export const BOSS_EVENT = 'now9_boss_housemates_updated';

export const INITIAL_HOUSEMATES = [
  { id: 'h1', name: 'Prerana', teluguName: 'ప్రేరణ', role: 'Actress', status: 'Safe', avatar: '👑', votes: 0, percent: 0, isNominated: false },
  { id: 'h2', name: 'Nikhil', teluguName: 'నిఖిల్', role: 'YouTuber', status: 'Safe', avatar: '⚡', votes: 0, percent: 0, isNominated: false },
  { id: 'h3', name: 'Vishnupriya', teluguName: 'విష్ణుప్రియ', role: 'Anchor', status: 'Nominated', avatar: '🌟', votes: 0, percent: 0, isNominated: true },
  { id: 'h4', name: 'Gautham', teluguName: 'గౌతమ్', role: 'Doctor/Actor', status: 'Danger Zone', avatar: '🔥', votes: 0, percent: 0, isNominated: true },
  { id: 'h5', name: 'Teja', teluguName: 'తేజ', role: 'Content Creator', status: 'Nominated', avatar: '🎭', votes: 0, percent: 0, isNominated: true }
];

function recalculatePercentages(list) {
  const totalVotes = list.reduce((sum, h) => sum + (h.votes || 0), 0);
  return list.map((h) => ({
    ...h,
    percent: totalVotes > 0 ? Math.round(((h.votes || 0) / totalVotes) * 1000) / 10 : 0
  }));
}

export function getPublishedHousemates() {
  if (typeof window === 'undefined') return INITIAL_HOUSEMATES;
  try {
    const raw = localStorage.getItem(BOSS_STORAGE_KEY);
    if (!raw) return INITIAL_HOUSEMATES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_HOUSEMATES;
  } catch {
    return INITIAL_HOUSEMATES;
  }
}

export function getBossFullState() {
  if (typeof window === 'undefined') {
    return { contestants: INITIAL_HOUSEMATES, tasks: [], videos: [], winner: null, seasonStats: {} };
  }
  try {
    const raw = localStorage.getItem(BOSS_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.contestants)) return parsed;
    }
  } catch {}
  return { contestants: getPublishedHousemates(), tasks: [], videos: [], winner: null, seasonStats: {} };
}

function saveStateAndNotify(payload, type = 'synced') {
  try {
    const list = payload?.contestants || [];
    localStorage.setItem(BOSS_STORAGE_KEY, JSON.stringify(list));
    localStorage.setItem(
      BOSS_STATE_KEY,
      JSON.stringify({
        contestants: list,
        tasks: payload?.tasks || [],
        videos: payload?.videos || [],
        winner: payload?.winner || null,
        seasonStats: payload?.seasonStats || {}
      })
    );
    window.dispatchEvent(new CustomEvent(BOSS_EVENT, { detail: { type, list, state: payload } }));
  } catch {}
}

function saveCacheAndNotify(list, type = 'synced') {
  const prev = getBossFullState();
  saveStateAndNotify({ ...prev, contestants: list }, type);
}

export function addHousemate({ name, teluguName = '', role = 'Contestant', status = 'Nominated', avatar = '🌟', imageUrl = '', bio = '' }) {
  if (typeof window === 'undefined') return null;
  const current = getPublishedHousemates();
  const isNominated = status === 'Nominated' || status === 'Danger Zone';
  const newHousemate = {
    id: `h_${Date.now()}`,
    contestantCode: `h_${Date.now()}`,
    name: name.trim(),
    teluguName: teluguName.trim() || name.trim(),
    role: role.trim() || 'Housemate',
    status: status || 'Nominated',
    avatar: avatar || '🌟',
    imageUrl: imageUrl || '',
    bio: bio || '',
    votes: 0,
    taskScore: 0,
    tasksWon: 0,
    percent: 0,
    isNominated
  };

  saveCacheAndNotify(recalculatePercentages([...current, newHousemate]), 'added');

  publicService
    .addBossContestant(newHousemate)
    .then((res) => {
      if (res?.data?.contestants) saveStateAndNotify(res.data, 'synced');
    })
    .catch((err) => console.warn('[BossStore] Backend add failed:', err.message));

  return newHousemate;
}

export function updateHousemate(id, updates) {
  if (typeof window === 'undefined') return;
  const current = getPublishedHousemates();
  const updated = recalculatePercentages(
    current.map((h) => {
      if (h.id === id) {
        const nextStatus = updates.status !== undefined ? updates.status : h.status;
        return { ...h, ...updates, isNominated: nextStatus === 'Nominated' || nextStatus === 'Danger Zone' };
      }
      return h;
    })
  );
  saveCacheAndNotify(updated, 'updated');

  publicService
    .updateBossContestant(id, updates)
    .then((res) => {
      if (res?.data?.contestants) saveCacheAndNotify(res.data.contestants, 'synced');
    })
    .catch(() => {});
  return updated;
}

export function deleteHousemate(id) {
  if (typeof window === 'undefined') return;
  const updated = recalculatePercentages(getPublishedHousemates().filter((h) => h.id !== id));
  saveCacheAndNotify(updated, 'deleted');

  publicService
    .deleteBossContestant(id)
    .then((res) => {
      if (res?.data?.contestants) saveCacheAndNotify(res.data.contestants, 'synced');
    })
    .catch(() => {});
  return updated;
}

export const BOSS_VOTED_TODAY_KEY = 'now9_boss_voted_today_v1';

function todayVoteDay() {
  return new Date().toISOString().slice(0, 10);
}

export function getMyBossVoteToday() {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(BOSS_VOTED_TODAY_KEY) || 'null');
    if (parsed && parsed.date === todayVoteDay() && parsed.contestantId) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveMyBossVoteToday(contestantId, contestantName = '') {
  if (typeof window === 'undefined' || !contestantId) return null;
  const entry = { date: todayVoteDay(), contestantId: String(contestantId), contestantName };
  try {
    localStorage.setItem(BOSS_VOTED_TODAY_KEY, JSON.stringify(entry));
  } catch {}
  return entry;
}

export async function syncMyBossVoteFromServer() {
  if (typeof window === 'undefined') return null;
  try {
    const res = await publicService.getMyBossVote();
    if (res?.data?.voted && res.data.vote?.contestantId) {
      return saveMyBossVoteToday(res.data.vote.contestantId, res.data.vote.contestantName || '');
    }
  } catch {}
  return getMyBossVoteToday();
}

export function resetHousemateVotes() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(BOSS_VOTED_TODAY_KEY);
  } catch {}
  const resetList = getPublishedHousemates().map((h) => ({ ...h, votes: 0, percent: 0 }));
  saveCacheAndNotify(resetList, 'reset');

  publicService
    .resetBossVotes()
    .then((res) => {
      if (res?.data?.contestants) saveCacheAndNotify(res.data.contestants, 'synced');
    })
    .catch(() => {});
  return resetList;
}

export function voteForHousemate(id) {
  if (typeof window === 'undefined') return { alreadyVoted: false };
  const current = getPublishedHousemates();
  const existingVote = getMyBossVoteToday();
  if (existingVote) {
    return { alreadyVoted: true, vote: existingVote, contestants: current };
  }

  let votedPerson = null;
  const updated = recalculatePercentages(
    current.map((h) => {
      if (h.id === id) {
        votedPerson = h;
        return { ...h, votes: (h.votes || 0) + 1 };
      }
      return h;
    })
  );
  if (votedPerson) {
    saveMyBossVoteToday(votedPerson.id, votedPerson.name);
  }
  saveCacheAndNotify(updated, 'voted');

  if (votedPerson) {
    recordCustomerActivity({
      type: 'boss-house',
      title: 'Boss of House Elimination Vote',
      detail: `Citizen voted to save "${votedPerson.name}" from elimination`,
      location: 'Citizen App (Boss of House)',
      icon: votedPerson.avatar || '👑',
      badgeColor: 'rose',
      badgeText: 'Boss of House'
    });
  }

  publicService
    .voteBossContestant(id)
    .then((res) => {
      if (res?.data?.contestants) saveStateAndNotify(res.data, 'synced');
    })
    .catch((err) => {
      console.warn('[BossStore] Backend vote sync failed:', err.message);
      if (err?.status === 409) {
        syncBossFromServer();
        syncMyBossVoteFromServer();
      }
    });

  return { alreadyVoted: false, vote: getMyBossVoteToday(), contestants: updated };
}

export async function syncBossFromServer() {
  if (typeof window === 'undefined') return null;
  try {
    const res = await publicService.getBossState();
    const payload = res?.data;
    if (res?.success && payload && Array.isArray(payload.contestants)) {
      saveStateAndNotify(payload, 'synced');
      return payload;
    }
  } catch (err) {
    console.warn('[BossStore] Server sync failed:', err.message);
  }
  return null;
}

export function subscribeBossState(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback(getBossFullState());
  window.addEventListener(BOSS_EVENT, handler);
  window.addEventListener('storage', handler);
  syncBossFromServer();
  const pollTimer = setInterval(syncBossFromServer, 12000);
  return () => {
    clearInterval(pollTimer);
    window.removeEventListener(BOSS_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function subscribeHousemates(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback(getPublishedHousemates());
  window.addEventListener(BOSS_EVENT, handler);
  window.addEventListener('storage', handler);
  syncBossFromServer();
  const pollTimer = setInterval(syncBossFromServer, 12000);
  return () => {
    clearInterval(pollTimer);
    window.removeEventListener(BOSS_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
