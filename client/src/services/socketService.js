import { io } from 'socket.io-client';
import { getStoredAuth } from './api';

const resolveSocketUrl = () => {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:5000';
    }
    return window.location.origin;
  }
  return 'http://localhost:5000';
};

let socketInstance = null;

export function getSocketClient() {
  if (typeof window === 'undefined') return null;
  if (!socketInstance) {
    const { accessToken } = getStoredAuth();
    socketInstance = io(resolveSocketUrl(), {
      autoConnect: true,
      transports: ['polling', 'websocket'],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
      auth: accessToken ? { token: accessToken } : {}
    });
  }
  return socketInstance;
}

export function reconnectSocketWithAuth() {
  if (!socketInstance) return getSocketClient();
  const { accessToken } = getStoredAuth();
  const prevToken = socketInstance.auth?.token || null;
  const nextToken = accessToken || null;
  if (prevToken === nextToken) return socketInstance;

  socketInstance.auth = nextToken ? { token: nextToken } : {};
  if (socketInstance.connected) {
    socketInstance.disconnect().connect();
  } else {
    socketInstance.connect();
  }
  return socketInstance;
}
