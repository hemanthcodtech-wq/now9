import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env, isAllowedCorsOrigin } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ROLES } from '../constants/roles.js';

let ioInstance = null;

export function initSockets(httpServer) {
  if (!env.SOCKET_ENABLED) {
    logger.info('Socket.IO disabled via configuration');
    return null;
  }

  ioInstance = new Server(httpServer, {
    transports: ['polling', 'websocket'],
    cors: {
      origin(origin, callback) {
        if (isAllowedCorsOrigin(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Socket origin ${origin} denied by CORS`));
      },
      credentials: true
    }
  });

  ioInstance.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

    if (!token) {
      socket.user = null;
      return next();
    }

    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
      socket.user = { id: decoded.sub, role: decoded.role };
    } catch {
      socket.user = null;
    }
    return next();
  });

  ioInstance.on('connection', (socket) => {
    socket.join('public');

    if (socket.user?.id) {
      socket.join(`user:${socket.user.id}`);
      if (socket.user.role === ROLES.ADMIN || socket.user.role === ROLES.SUPER_ADMIN) {
        socket.join('admin');
      }
    }

    socket.on('subscribe:poll', (pollId) => {
      if (pollId) socket.join(`poll:${pollId}`);
    });

    socket.on('subscribe:survey', (surveyId) => {
      if (surveyId) socket.join(`survey:${surveyId}`);
    });

    socket.on('subscribe:admin', () => {
      if (socket.user && (socket.user.role === ROLES.ADMIN || socket.user.role === ROLES.SUPER_ADMIN)) {
        socket.join('admin');
      }
    });

    // In-App Live Casting (WebRTC peer signaling + 1fps live keyframe relay fallback)
    socket.on('live:caster-start', (meta = {}) => {
      socket.data.isLiveCaster = true;
      socket.join('live-broadcaster');
      ioInstance.to('public').emit('live:caster-active', {
        casterSocketId: socket.id,
        title: meta.title || '',
        host: meta.host || 'Now9 Studio'
      });
    });

    socket.on('live:caster-stop', () => {
      socket.data.isLiveCaster = false;
      socket.leave('live-broadcaster');
      ioInstance.to('public').emit('live:caster-ended', { casterSocketId: socket.id });
    });

    socket.on('live:viewer-join', () => {
      ioInstance.to('live-broadcaster').emit('live:viewer-joined', { viewerSocketId: socket.id });
    });

    socket.on('live:webrtc-offer', ({ targetSocketId, sdp }) => {
      if (targetSocketId && sdp) {
        ioInstance.to(targetSocketId).emit('live:webrtc-offer', { fromSocketId: socket.id, sdp });
      }
    });

    socket.on('live:webrtc-answer', ({ targetSocketId, sdp }) => {
      if (targetSocketId && sdp) {
        ioInstance.to(targetSocketId).emit('live:webrtc-answer', { fromSocketId: socket.id, sdp });
      }
    });

    socket.on('live:ice-candidate', ({ targetSocketId, candidate }) => {
      if (targetSocketId && candidate) {
        ioInstance.to(targetSocketId).emit('live:ice-candidate', { fromSocketId: socket.id, candidate });
      }
    });

    socket.on('live:frame', (framePayload) => {
      if (framePayload?.imageData) {
        socket.to('public').emit('live:frame', framePayload);
      }
    });

    socket.on('disconnect', () => {
      if (socket.data?.isLiveCaster) {
        ioInstance.to('public').emit('live:caster-ended', { casterSocketId: socket.id });
      }
    });
  });

  logger.info('Socket.IO server initialized');
  return ioInstance;
}

export function emitSocketEvent(room, eventName, payload) {
  if (!ioInstance) return;
  ioInstance.to(room).emit(eventName, payload);
}

export function getSocketServer() {
  return ioInstance;
}
