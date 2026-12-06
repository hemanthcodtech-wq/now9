import { useEffect } from 'react';
import { getSocketClient, reconnectSocketWithAuth } from '../services/socketService';
import { invalidateFetchCache } from './useFetch';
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
      invalidateFetchCache('now9:broadcasts');
      syncBroadcastFromServer();
    };
    const onNews = () => {
      invalidateFetchCache('now9:news');
      syncNewsFromServer();
    };
    const onBoss = () => {
      invalidateFetchCache('now9:boss');
      syncBossFromServer();
    };
    const onVideo = () => {
      invalidateFetchCache('now9:videos');
      syncCommonTalksFromServer();
    };
    const onBallot = (payload) => {
      if (payload?.standings) applyServerStandings(payload.standings);
      invalidateFetchCache('now9:admin:dashboard');
    };
    const onPoll = () => {
      invalidateFetchCache('now9:polls');
      invalidateFetchCache('now9:admin:dashboard');
      window.dispatchEvent(new CustomEvent('now9_polls_updated'));
    };
    const onConstituency = (payload) => {
      window.dispatchEvent(new CustomEvent('now9_constituencies_updated', { detail: payload }));
    };

    if (isAdmin) {
      socket.emit('subscribe:admin');
    }

    socket.on('broadcast:updated', onBroadcast);
    socket.on('news:published', onNews);
    socket.on('boss:updated', onBoss);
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
      socket.off('boss:updated', onBoss);
      socket.off('video:uploaded', onVideo);
      socket.off('ballot:cast', onBallot);
      socket.off('poll:voted', onPoll);
      socket.off('constituency:options_updated', onConstituency);
      socket.off('constituency:updated', onConstituency);
      window.removeEventListener('now9_auth_changed', onAuthChanged);
    };
  }, [isAdmin]);
}
