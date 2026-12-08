import { z } from 'zod';
import { Broadcast } from '../models/Broadcast.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { NotFoundError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from '../services/audit.service.js';
import { cacheStore } from '../config/redis.js';

export const startBroadcastSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(300),
    subtitle: z.string().trim().max(300).optional(),
    host: z.string().trim().max(120).optional(),
    constituency: z.string().trim().max(120).optional(),
    videoUrl: z.string().optional(),
    thumbnailUrl: z.string().optional(),
    castMode: z.enum(['YOUTUBE', 'MP4', 'IN_APP_LIVE']).optional(),
    isGlobal: z.boolean().optional()
  })
};

export const listBroadcasts = asyncHandler(async (_req, res) => {
  const [active, recorded] = await Promise.all([
    Broadcast.findOne({ isLive: true, status: 'LIVE' }).sort({ startedAt: -1 }).lean(),
    Broadcast.find({ isLive: false, status: 'RECORDED' }).sort({ createdAt: -1 }).limit(30).lean()
  ]);

  return sendSuccess(res, {
    message: 'Broadcasts fetched',
    data: {
      activeBroadcast: active
        ? { ...active, id: String(active._id) }
        : { isLive: false },
      recordedSessions: recorded.map((r) => ({ ...r, id: String(r._id) }))
    }
  });
});

export const startBroadcast = asyncHandler(async (req, res) => {
  // Archive any existing live broadcasts cleanly
  await Broadcast.updateMany(
    { isLive: true },
    { $set: { isLive: false, status: 'RECORDED', endedAt: new Date() } }
  );

  const rawUrl = String(req.body.videoUrl || '').trim();
  const isYt = /(?:youtube\.com|youtu\.be)/i.test(rawUrl);
  const resolvedCastMode = req.body.castMode || (isYt ? 'YOUTUBE' : rawUrl ? 'MP4' : 'IN_APP_LIVE');
  const resolvedVideoUrl =
    resolvedCastMode === 'IN_APP_LIVE'
      ? rawUrl
      : rawUrl || 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4';

  const broadcast = await Broadcast.create({
    title: req.body.title,
    subtitle: req.body.subtitle || 'Now9 Live Stream • AP & Telangana',
    host: req.body.host || 'Now9 Prime Editor',
    constituency: req.body.constituency || 'Global (All Constituencies)',
    isGlobal: req.body.isGlobal !== false,
    isLive: true,
    status: 'LIVE',
    startedAt: new Date(),
    viewers: 1,
    castMode: resolvedCastMode,
    thumbnailUrl: req.body.thumbnailUrl || '/assets/news_debate_studio.jpg',
    videoUrl: resolvedVideoUrl,
    createdBy: req.user._id
  });

  const payload = { ...broadcast.toObject(), id: String(broadcast._id) };
  await Promise.all([cacheStore.del('public:home'), cacheStore.clearPrefix('admin:dashboard:')]);
  emitSocketEvent('public', 'broadcast:updated', { activeBroadcast: payload });
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BROADCAST_STARTED',
    resourceType: 'BROADCAST',
    resourceId: broadcast._id,
    req
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Live broadcast started',
    data: { activeBroadcast: payload }
  });
});

export const stopBroadcast = asyncHandler(async (req, res) => {
  const active = await Broadcast.findOne({ isLive: true, status: 'LIVE' }).sort({ startedAt: -1 });
  let archived = null;

  if (active) {
    const endedAt = new Date();
    const durationSec = Math.max(10, Math.floor((endedAt - active.startedAt) / 1000));
    const mins = Math.floor(durationSec / 60);
    const secs = durationSec % 60;
    active.isLive = false;
    active.status = 'RECORDED';
    active.endedAt = endedAt;
    active.duration = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    await active.save();
    archived = { ...active.toObject(), id: String(active._id) };
  }

  await Promise.all([cacheStore.del('public:home'), cacheStore.clearPrefix('admin:dashboard:')]);
  emitSocketEvent('public', 'broadcast:updated', { activeBroadcast: { isLive: false }, newRecorded: archived });
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BROADCAST_STOPPED',
    resourceType: 'BROADCAST',
    resourceId: active?._id || '',
    req
  });

  return sendSuccess(res, {
    message: 'Live broadcast ended and archived',
    data: { activeBroadcast: { isLive: false }, newRecorded: archived }
  });
});

export const deleteBroadcast = asyncHandler(async (req, res) => {
  const item = await Broadcast.findByIdAndDelete(req.params.id);
  if (!item) throw new NotFoundError('Broadcast session not found');
  await Promise.all([cacheStore.del('public:home'), cacheStore.clearPrefix('admin:dashboard:')]);
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BROADCAST_DELETED',
    resourceType: 'BROADCAST',
    resourceId: req.params.id,
    req
  });
  return sendSuccess(res, { message: 'Broadcast session deleted' });
});
