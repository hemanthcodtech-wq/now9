import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env, isAllowedCorsOrigin } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ROLES } from '../constants/roles.js';
import { Broadcast } from '../models/Broadcast.js';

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

    socket.on('subscribe:show', (showId) => {
      if (showId) socket.join(`show:${showId}`);
    });

    socket.on('unsubscribe:show', (showId) => {
      if (showId) socket.leave(`show:${showId}`);
    });

    socket.on('subscribe:admin', () => {
      if (socket.user && (socket.user.role === ROLES.ADMIN || socket.user.role === ROLES.SUPER_ADMIN)) {
        socket.join('admin');
      }
    });

    socket.on('subscribe:broadcast', (broadcastId) => {
      if (!broadcastId) return;
      const room = `broadcast:${broadcastId}`;
      socket.join(room);
      socket.data.broadcastRoom = room;
      socket.data.broadcastId = broadcastId;
      const count = ioInstance.sockets.adapter.rooms.get(room)?.size || 1;
      ioInstance.to(room).emit('broadcast:viewers', { broadcastId, viewers: count });
      Broadcast.updateOne(
        { _id: broadcastId, isLive: true },
        { $set: { viewers: count }, $max: { peakViewers: count } }
      ).catch(() => {});
    });

    socket.on('unsubscribe:broadcast', (broadcastId) => {
      if (!broadcastId) return;
      const room = `broadcast:${broadcastId}`;
      socket.leave(room);
      const count = ioInstance.sockets.adapter.rooms.get(room)?.size || 0;
      ioInstance.to(room).emit('broadcast:viewers', { broadcastId, viewers: count });
    });

    socket.on('broadcast:reaction', ({ broadcastId, emoji = '❤️' } = {}) => {
      if (broadcastId) {
        ioInstance.to(`broadcast:${broadcastId}`).emit('broadcast:reaction', {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          emoji: String(emoji).slice(0, 8)
        });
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

    // Multi-room Citizen Social Live Streams (scoped by roomId)
    socket.on('social:live-caster-start', ({ roomId } = {}) => {
      if (!roomId) return;
      socket.data.socialLiveRoom = roomId;
      socket.join(`social-live:${roomId}`);
      socket.join(`social-live-host:${roomId}`);
    });

    socket.on('social:live-caster-stop', ({ roomId } = {}) => {
      const targetRoom = roomId || socket.data?.socialLiveRoom;
      if (!targetRoom) return;
      socket.data.socialLiveRoom = null;
      socket.leave(`social-live-host:${targetRoom}`);
      ioInstance.to(`social-live:${targetRoom}`).emit('social:live-ended', { liveRoomId: targetRoom });
    });

    socket.on('social:live-join', ({ roomId } = {}) => {
      if (!roomId) return;
      socket.join(`social-live:${roomId}`);
      const roomSize = ioInstance.sockets.adapter.rooms.get(`social-live:${roomId}`)?.size || 1;
      ioInstance.to(`social-live:${roomId}`).emit('social:live-viewers', { roomId, viewers: roomSize });
      ioInstance.to(`social-live-host:${roomId}`).emit('social:live-viewer-joined', {
        roomId,
        viewerSocketId: socket.id
      });
    });

    socket.on('social:live-leave', ({ roomId } = {}) => {
      if (!roomId) return;
      socket.leave(`social-live:${roomId}`);
      const roomSize = ioInstance.sockets.adapter.rooms.get(`social-live:${roomId}`)?.size || 0;
      ioInstance.to(`social-live:${roomId}`).emit('social:live-viewers', { roomId, viewers: roomSize });
    });

    socket.on('social:live-frame', ({ roomId, imageData } = {}) => {
      if (roomId && imageData) {
        socket.to(`social-live:${roomId}`).emit('social:live-frame', { roomId, imageData, ts: Date.now() });
      }
    });

    socket.on('social:live-offer', ({ roomId, targetSocketId, sdp } = {}) => {
      if (targetSocketId && sdp) {
        ioInstance.to(targetSocketId).emit('social:live-offer', { roomId, fromSocketId: socket.id, sdp });
      }
    });

    socket.on('social:live-answer', ({ roomId, targetSocketId, sdp } = {}) => {
      if (targetSocketId && sdp) {
        ioInstance.to(targetSocketId).emit('social:live-answer', { roomId, fromSocketId: socket.id, sdp });
      }
    });

    socket.on('social:live-ice', ({ roomId, targetSocketId, candidate } = {}) => {
      if (targetSocketId && candidate) {
        ioInstance.to(targetSocketId).emit('social:live-ice', { roomId, fromSocketId: socket.id, candidate });
      }
    });

    socket.on('social:live-chat', ({ roomId, author, text } = {}) => {
      if (roomId && text && String(text).trim()) {
        ioInstance.to(`social-live:${roomId}`).emit('social:live-chat', {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          roomId,
          author: String(author || 'Citizen').slice(0, 60),
          text: String(text).trim().slice(0, 300),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        });
      }
    });

    socket.on('social:live-reaction', ({ roomId, emoji = '❤️' } = {}) => {
      if (roomId) {
        ioInstance.to(`social-live:${roomId}`).emit('social:live-reaction', {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          emoji: String(emoji).slice(0, 8)
        });
      }
    });

    socket.on('disconnect', () => {
      if (socket.data?.isLiveCaster) {
        ioInstance.to('public').emit('live:caster-ended', { casterSocketId: socket.id });
      }
      if (socket.data?.socialLiveRoom) {
        ioInstance.to(`social-live:${socket.data.socialLiveRoom}`).emit('social:live-ended', {
          liveRoomId: socket.data.socialLiveRoom
        });
      }
      if (socket.data?.broadcastId) {
        const room = `broadcast:${socket.data.broadcastId}`;
        const remaining = ioInstance.sockets.adapter.rooms.get(room)?.size || 0;
        ioInstance.to(room).emit('broadcast:viewers', {
          broadcastId: socket.data.broadcastId,
          viewers: Math.max(0, remaining)
        });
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
