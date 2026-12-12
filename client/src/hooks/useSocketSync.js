import { useEffect } from 'react';
import { getSocketClient, reconnectSocketWithAuth } from '../services/socketService';
import { invalidateFetchCache } from './useFetch';
import { invalidateApiGetCache } from '../services/api';
import { syncBroadcastFromServer } from '../data/liveBroadcastStore';
import { syncNewsFromServer } from '../data/newsStore';
import { syncBossFromServer } from '../data/bossStore';
import { syncCommonTalksFromServer } from '../data/commonTalksStore';
import { applyServerStandings } from '../data/voteStore';

export function useSocketSync({ isAdmin = false } = {}) {
  useEffect(() => {
    const socket = getSocketClient();
    if (!socket) return undefined;

    const onBroadcast = () => {
      invalidateApiGetCache('/broadcasts');
      invalidateFetchCache('now9:broadcasts');
      syncBroadcastFromServer();
    };
    const onNews = () => {
      invalidateApiGetCache('/news');
      invalidateFetchCache('now9:news');
      syncNewsFromServer();
    };
    const onJobs = (payload) => {
      invalidateApiGetCache('/jobs');
      invalidateFetchCache('now9:jobs');
      window.dispatchEvent(new CustomEvent('now9_jobs_updated', { detail: payload || {} }));
    };
    const onBoss = () => {
      invalidateApiGetCache('/boss');
      invalidateFetchCache('now9:boss');
      syncBossFromServer();
    };
    const onShows = (payload) => {
      invalidateApiGetCache('/shows');
      invalidateFetchCache('now9:shows');
      window.dispatchEvent(new CustomEvent('now9_shows_updated', { detail: payload || {} }));
    };
    const onVideo = () => {
      invalidateApiGetCache('/videos');
      invalidateFetchCache('now9:videos');
      syncCommonTalksFromServer();
    };
    const onBallot = (payload) => {
      invalidateApiGetCache('/ballots');
      invalidateApiGetCache('/admin/dashboard');
      if (payload?.standings) applyServerStandings(payload.standings);
      invalidateFetchCache('now9:admin:dashboard');
    };
    const onPoll = () => {
      invalidateApiGetCache('/polls');
      invalidateApiGetCache('/admin/dashboard');
      invalidateFetchCache('now9:polls');
      invalidateFetchCache('now9:admin:dashboard');
      window.dispatchEvent(new CustomEvent('now9_polls_updated'));
    };
    const onConstituency = (payload) => {
      invalidateApiGetCache('/constituencies');
      window.dispatchEvent(new CustomEvent('now9_constituencies_updated', { detail: payload }));
    };

    if (isAdmin) {
      socket.emit('subscribe:admin');
    }

    socket.on('broadcast:updated', onBroadcast);
    socket.on('news:published', onNews);
    socket.on('jobs:updated', onJobs);
    socket.on('boss:updated', onBoss);
    socket.on('shows:updated', onShows);
    socket.on('shows:poll-voted', onShows);
    socket.on('video:uploaded', onVideo);
    socket.on('ballot:cast', onBallot);
    socket.on('poll:voted', onPoll);
    socket.on('constituency:options_updated', onConstituency);
    socket.on('constituency:updated', onConstituency);

    const onAuthChanged = () => reconnectSocketWithAuth();
    window.addEventListener('now9_auth_changed', onAuthChanged);

    return () => {
      socket.off('broadcast:updated', onBroadcast);
      socket.off('news:published', onNews);
      socket.off('jobs:updated', onJobs);
      socket.off('boss:updated', onBoss);
      socket.off('shows:updated', onShows);
      socket.off('shows:poll-voted', onShows);
      socket.off('video:uploaded', onVideo);
      socket.off('ballot:cast', onBallot);
      socket.off('poll:voted', onPoll);
      socket.off('constituency:options_updated', onConstituency);
      socket.off('constituency:updated', onConstituency);
      window.removeEventListener('now9_auth_changed', onAuthChanged);
    };
  }, [isAdmin]);
}
