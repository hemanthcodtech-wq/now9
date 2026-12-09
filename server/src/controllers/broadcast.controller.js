import { z } from 'zod';
import { Broadcast } from '../models/Broadcast.js';
import { BroadcastChat } from '../models/BroadcastChat.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { BadRequestError, NotFoundError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from '../services/audit.service.js';
import { cacheStore } from '../config/redis.js';
import { ROLES } from '../constants/roles.js';
import { deriveVoterKey } from '../utils/crypto.js';

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

function extractYouTubeIdServer(rawUrl = '') {
  const input = String(rawUrl || '').trim();
  if (!input) return null;
  try {
    const parsed = new URL(input);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      const candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && YOUTUBE_ID_REGEX.test(v)) return v;
      const segs = parsed.pathname.split('/').filter(Boolean);
      if (segs.length >= 2 && ['live', 'embed', 'shorts', 'v'].includes(segs[0])) {
        return YOUTUBE_ID_REGEX.test(segs[1]) ? segs[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function resolveBroadcastThumbnail(thumbnailUrl, videoUrl) {
  const custom = String(thumbnailUrl || '').trim();
  if (custom) return custom;
  const ytId = extractYouTubeIdServer(videoUrl);
  if (ytId) return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
  return '/assets/news_debate_studio.jpg';
}

function resolveCastMode(castMode, videoUrl) {
  if (castMode) return castMode;
  const raw = String(videoUrl || '').trim();
  if (/(?:youtube\.com|youtu\.be)/i.test(raw)) return 'YOUTUBE';
  if (raw) return 'MP4';
  return 'IN_APP_LIVE';
}

async function clearBroadcastCaches() {
  await Promise.all([
    cacheStore.clearPrefix('broadcasts:'),
    cacheStore.del('public:home'),
    cacheStore.clearPrefix('admin:dashboard:')
  ]);
}

function serializeBroadcast(doc) {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    ...plain,
    id: String(plain._id),
    thumbnail: plain.thumbnailUrl || '/assets/news_debate_studio.jpg'
  };
}

let autoStartLock = null;
export async function activateDueScheduledBroadcasts() {
  if (autoStartLock) return autoStartLock;
  autoStartLock = (async () => {
    try {
      const now = new Date();
      const due = await Broadcast.findOne({
        status: 'SCHEDULED',
        autoStart: true,
        scheduledStartAt: { $lte: now }
      })
        .sort({ scheduledStartAt: -1 })
        .lean();

      if (!due) return null;

      // Archive any prior live stream first
      await Broadcast.updateMany(
        { isLive: true, _id: { $ne: due._id } },
        {
          $set: {
            isLive: false,
            status: 'RECORDED',
            endedAt: now
          }
        }
      );

      const promoted = await Broadcast.findOneAndUpdate(
        { _id: due._id, status: 'SCHEDULED' },
        {
          $set: {
            status: 'LIVE',
            isLive: true,
            startedAt: due.scheduledStartAt || now,
            viewers: Math.max(1, due.viewers || 1),
            peakViewers: Math.max(1, due.peakViewers || 1)
          }
        },
        { new: true }
      );

      if (!promoted) return null;

      const payload = serializeBroadcast(promoted);
      await clearBroadcastCaches();
      emitSocketEvent('public', 'broadcast:updated', { activeBroadcast: payload });
      return payload;
    } catch {
      return null;
    } finally {
      autoStartLock = null;
    }
  })();

  return autoStartLock;
}

export const startBroadcastSchema = {
  body: z.object({
    scheduledId: z.string().trim().optional(),
    title: z.string().trim().min(2).max(300).optional(),
    language: z.enum(['en', 'te']).optional(),
    subtitle: z.string().trim().max(400).optional(),
    topic: z.string().trim().max(140).optional(),
    description: z.string().trim().max(2000).optional(),
    host: z.string().trim().max(120).optional(),
    constituency: z.string().trim().max(120).optional(),
    videoUrl: z.string().optional(),
    thumbnailUrl: z.string().optional(),
    castMode: z.enum(['YOUTUBE', 'MP4', 'IN_APP_LIVE']).optional(),
    visibilityMode: z.enum(['UNLISTED_WEBSITE', 'PUBLIC', 'IN_APP_ONLY']).optional(),
    chatEnabled: z.boolean().optional(),
    isGlobal: z.boolean().optional()
  })
};

export const scheduleBroadcastSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(300),
    language: z.enum(['en', 'te']).optional(),
    subtitle: z.string().trim().max(400).optional(),
    topic: z.string().trim().max(140).optional(),
    description: z.string().trim().max(2000).optional(),
    host: z.string().trim().max(120).optional(),
    constituency: z.string().trim().max(120).optional(),
    scheduledStartAt: z.string().min(1),
    autoStart: z.boolean().optional(),
    videoUrl: z.string().optional(),
    thumbnailUrl: z.string().optional(),
    castMode: z.enum(['YOUTUBE', 'MP4', 'IN_APP_LIVE']).optional(),
    visibilityMode: z.enum(['UNLISTED_WEBSITE', 'PUBLIC', 'IN_APP_ONLY']).optional(),
    chatEnabled: z.boolean().optional(),
    isGlobal: z.boolean().optional()
  })
};

export const updateBroadcastSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(300).optional(),
    language: z.enum(['en', 'te']).optional(),
    subtitle: z.string().trim().max(400).optional(),
    topic: z.string().trim().max(140).optional(),
    description: z.string().trim().max(2000).optional(),
    host: z.string().trim().max(120).optional(),
    constituency: z.string().trim().max(120).optional(),
    scheduledStartAt: z.string().nullable().optional(),
    autoStart: z.boolean().optional(),
    videoUrl: z.string().optional(),
    recordingUrl: z.string().optional(),
    recordingSaved: z.boolean().optional(),
    thumbnailUrl: z.string().optional(),
    duration: z.string().trim().max(20).optional(),
    notes: z.string().trim().max(1500).optional(),
    castMode: z.enum(['YOUTUBE', 'MP4', 'IN_APP_LIVE']).optional(),
    visibilityMode: z.enum(['UNLISTED_WEBSITE', 'PUBLIC', 'IN_APP_ONLY']).optional(),
    chatEnabled: z.boolean().optional()
  })
};

export const stopBroadcastSchema = {
  body: z
    .object({
      title: z.string().trim().max(300).optional(),
      recordingUrl: z.string().optional(),
      thumbnailUrl: z.string().optional(),
      notes: z.string().trim().max(1500).optional()
    })
    .optional()
};

export const postBroadcastChatSchema = {
  body: z.object({
    authorName: z.string().trim().max(80).optional(),
    message: z.string().trim().min(1).max(600),
    replyToId: z.string().trim().nullable().optional()
  })
};

export const saveRecordingSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(300),
    language: z.enum(['en', 'te']).optional(),
    topic: z.string().trim().max(140).optional(),
    subtitle: z.string().trim().max(400).optional(),
    host: z.string().trim().max(120).optional(),
    recordingUrl: z.string().trim().min(4).max(2000),
    thumbnailUrl: z.string().optional(),
    duration: z.string().trim().max(20).optional(),
    notes: z.string().trim().max(1500).optional(),
    chatEnabled: z.boolean().optional()
  })
};

export const listBroadcasts = asyncHandler(async (_req, res) => {
  await activateDueScheduledBroadcasts();

  const data = await cacheStore.coalesce('broadcasts:list', 5, async () => {
    const [active, scheduled, recorded] = await Promise.all([
      Broadcast.findOne({ isLive: true, status: 'LIVE' }).sort({ startedAt: -1 }).lean(),
      Broadcast.find({ status: 'SCHEDULED' }).sort({ scheduledStartAt: 1, createdAt: -1 }).limit(30).lean(),
      Broadcast.find({ isLive: false, status: 'RECORDED' }).sort({ endedAt: -1, createdAt: -1 }).limit(50).lean()
    ]);

    const activeSerialized = active ? serializeBroadcast(active) : { isLive: false };
    const scheduledList = scheduled.map(serializeBroadcast);
    const recordedList = recorded.map(serializeBroadcast);

    return {
      activeBroadcast: activeSerialized,
      scheduledBroadcasts: scheduledList,
      recordedSessions: recordedList,
      records: [
        ...(active ? [activeSerialized] : []),
        ...scheduledList,
        ...recordedList
      ]
    };
  });

  return sendSuccess(res, {
    message: 'Broadcasts fetched',
    data
  });
});

export const scheduleBroadcast = asyncHandler(async (req, res) => {
  const scheduledDate = new Date(req.body.scheduledStartAt);
  if (Number.isNaN(scheduledDate.getTime())) {
    throw new BadRequestError('Invalid scheduledStartAt date/time');
  }

  const rawUrl = String(req.body.videoUrl || '').trim();
  const resolvedCastMode = resolveCastMode(req.body.castMode, rawUrl);
  const resolvedThumb = resolveBroadcastThumbnail(req.body.thumbnailUrl, rawUrl);

  const created = await Broadcast.create({
    title: req.body.title,
    language: req.body.language === 'te' ? 'te' : 'en',
    subtitle: req.body.subtitle || 'Scheduled Live News Broadcast • Now9 Studio',
    topic: req.body.topic || 'Live News Special',
    description: req.body.description || '',
    host: req.body.host || 'Now9 Prime Editor',
    constituency: req.body.constituency || 'Global (All Constituencies)',
    isGlobal: req.body.isGlobal !== false,
    isLive: false,
    status: 'SCHEDULED',
    scheduledStartAt: scheduledDate,
    autoStart: req.body.autoStart !== false,
    castMode: resolvedCastMode,
    visibilityMode: req.body.visibilityMode || 'UNLISTED_WEBSITE',
    chatEnabled: req.body.chatEnabled !== false,
    thumbnailUrl: resolvedThumb,
    videoUrl: rawUrl,
    createdBy: req.user._id
  });

  const payload = serializeBroadcast(created);
  await clearBroadcastCaches();
  await activateDueScheduledBroadcasts();
  emitSocketEvent('public', 'broadcast:updated', { scheduledBroadcast: payload });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BROADCAST_SCHEDULED',
    resourceType: 'BROADCAST',
    resourceId: created._id,
    req
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Live broadcast scheduled successfully',
    data: payload
  });
});

export const startBroadcast = asyncHandler(async (req, res) => {
  const now = new Date();
  let broadcast;

  if (req.body.scheduledId) {
    const existing = await Broadcast.findById(req.body.scheduledId);
    if (!existing) throw new NotFoundError('Scheduled broadcast not found');

    await Broadcast.updateMany(
      { isLive: true, _id: { $ne: existing._id } },
      { $set: { isLive: false, status: 'RECORDED', endedAt: now } }
    );

    if (req.body.title) existing.title = req.body.title;
    if (req.body.language) existing.language = req.body.language;
    if (req.body.videoUrl !== undefined) existing.videoUrl = String(req.body.videoUrl || '').trim();
    if (req.body.thumbnailUrl !== undefined) {
      existing.thumbnailUrl = resolveBroadcastThumbnail(req.body.thumbnailUrl, existing.videoUrl);
    }
    existing.isLive = true;
    existing.status = 'LIVE';
    existing.startedAt = now;
    existing.viewers = Math.max(1, existing.viewers || 1);
    existing.peakViewers = Math.max(1, existing.peakViewers || 1);
    await existing.save();
    broadcast = existing;
  } else {
    if (!req.body.title || req.body.title.trim().length < 2) {
      throw new BadRequestError('Broadcast title is required');
    }

    await Broadcast.updateMany(
      { isLive: true },
      { $set: { isLive: false, status: 'RECORDED', endedAt: now } }
    );

    const rawUrl = String(req.body.videoUrl || '').trim();
    const resolvedCastMode = resolveCastMode(req.body.castMode, rawUrl);
    const resolvedVideoUrl =
      resolvedCastMode === 'IN_APP_LIVE'
        ? rawUrl
        : rawUrl || 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4';

    broadcast = await Broadcast.create({
      title: req.body.title,
      language: req.body.language === 'te' ? 'te' : 'en',
      subtitle: req.body.subtitle || 'Now9 Live Stream • AP & Telangana',
      topic: req.body.topic || 'Live News Special',
      description: req.body.description || '',
      host: req.body.host || 'Now9 Prime Editor',
      constituency: req.body.constituency || 'Global (All Constituencies)',
      isGlobal: req.body.isGlobal !== false,
      isLive: true,
      status: 'LIVE',
      startedAt: now,
      viewers: 1,
      peakViewers: 1,
      castMode: resolvedCastMode,
      visibilityMode: req.body.visibilityMode || 'UNLISTED_WEBSITE',
      chatEnabled: req.body.chatEnabled !== false,
      thumbnailUrl: resolveBroadcastThumbnail(req.body.thumbnailUrl, resolvedVideoUrl),
      videoUrl: resolvedVideoUrl,
      createdBy: req.user._id
    });
  }

  const payload = serializeBroadcast(broadcast);
  await clearBroadcastCaches();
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

export const updateBroadcast = asyncHandler(async (req, res) => {
  const doc = await Broadcast.findById(req.params.id);
  if (!doc) throw new NotFoundError('Broadcast record not found');

  const fields = [
    'title',
    'language',
    'subtitle',
    'topic',
    'description',
    'host',
    'constituency',
    'autoStart',
    'notes',
    'duration',
    'castMode',
    'visibilityMode',
    'chatEnabled'
  ];
  for (const key of fields) {
    if (req.body[key] !== undefined) doc[key] = req.body[key];
  }

  if (req.body.scheduledStartAt !== undefined) {
    if (req.body.scheduledStartAt === null || req.body.scheduledStartAt === '') {
      doc.scheduledStartAt = null;
    } else {
      const parsed = new Date(req.body.scheduledStartAt);
      if (Number.isNaN(parsed.getTime())) throw new BadRequestError('Invalid scheduledStartAt date');
      doc.scheduledStartAt = parsed;
    }
  }

  if (req.body.videoUrl !== undefined) {
    doc.videoUrl = String(req.body.videoUrl || '').trim();
    if (!req.body.castMode) {
      doc.castMode = resolveCastMode(undefined, doc.videoUrl);
    }
  }

  if (req.body.recordingUrl !== undefined) {
    doc.recordingUrl = String(req.body.recordingUrl || '').trim();
    doc.recordingSaved = Boolean(doc.recordingUrl || doc.videoUrl);
  }

  if (req.body.recordingSaved !== undefined) {
    doc.recordingSaved = Boolean(req.body.recordingSaved);
  }

  if (req.body.thumbnailUrl !== undefined) {
    doc.thumbnailUrl = resolveBroadcastThumbnail(req.body.thumbnailUrl, doc.recordingUrl || doc.videoUrl);
  }

  await doc.save();
  const payload = serializeBroadcast(doc);
  await clearBroadcastCaches();
  emitSocketEvent('public', 'broadcast:updated', {
    activeBroadcast: doc.isLive ? payload : undefined,
    updatedBroadcast: payload
  });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BROADCAST_UPDATED',
    resourceType: 'BROADCAST',
    resourceId: doc._id,
    changes: req.body,
    req
  });

  return sendSuccess(res, {
    message: 'Broadcast updated successfully',
    data: payload
  });
});

export const stopBroadcast = asyncHandler(async (req, res) => {
  const active = req.params.id
    ? await Broadcast.findById(req.params.id)
    : await Broadcast.findOne({ isLive: true, status: 'LIVE' }).sort({ startedAt: -1 });

  let archived = null;

  if (active) {
    const endedAt = new Date();
    const startRef = active.startedAt || active.createdAt || endedAt;
    const durationSec = Math.max(10, Math.floor((endedAt - startRef) / 1000));
    const mins = Math.floor(durationSec / 60);
    const secs = durationSec % 60;

    if (req.body?.title) active.title = req.body.title;
    if (req.body?.notes !== undefined) active.notes = req.body.notes;
    if (req.body?.thumbnailUrl) active.thumbnailUrl = req.body.thumbnailUrl;

    const suppliedRecording = String(req.body?.recordingUrl || '').trim();
    const archiveUrl = suppliedRecording || active.recordingUrl || active.videoUrl || '';

    active.isLive = false;
    active.status = 'RECORDED';
    active.endedAt = endedAt;
    active.duration = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    active.recordingUrl = archiveUrl;
    active.recordingSaved = Boolean(archiveUrl);
    if (!active.videoUrl && archiveUrl) active.videoUrl = archiveUrl;

    await active.save();
    archived = serializeBroadcast(active);
  }

  await clearBroadcastCaches();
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
    message: 'Live broadcast ended and saved to recordings',
    data: { activeBroadcast: { isLive: false }, newRecorded: archived }
  });
});

export const saveRecording = asyncHandler(async (req, res) => {
  const rawUrl = String(req.body.recordingUrl || '').trim();
  const resolvedCastMode = resolveCastMode(undefined, rawUrl);
  const resolvedThumb = resolveBroadcastThumbnail(req.body.thumbnailUrl, rawUrl);
  const now = new Date();

  const doc = await Broadcast.create({
    title: req.body.title,
    language: req.body.language === 'te' ? 'te' : 'en',
    topic: req.body.topic || 'Recorded News Stream',
    subtitle: req.body.subtitle || 'Archived Stream Recording',
    host: req.body.host || 'Now9 Prime Editor',
    constituency: 'Global (All Constituencies)',
    isGlobal: true,
    isLive: false,
    status: 'RECORDED',
    startedAt: now,
    endedAt: now,
    duration: req.body.duration || '15:00',
    viewers: 0,
    peakViewers: 0,
    thumbnailUrl: resolvedThumb,
    videoUrl: rawUrl,
    recordingUrl: rawUrl,
    recordingSaved: true,
    castMode: resolvedCastMode,
    visibilityMode: 'UNLISTED_WEBSITE',
    chatEnabled: req.body.chatEnabled !== false,
    notes: req.body.notes || '',
    createdBy: req.user._id
  });

  const payload = serializeBroadcast(doc);
  await clearBroadcastCaches();
  emitSocketEvent('public', 'broadcast:updated', { newRecorded: payload });
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BROADCAST_RECORDING_SAVED',
    resourceType: 'BROADCAST',
    resourceId: doc._id,
    req
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Stream recording & YouTube link saved to archive',
    data: payload
  });
});

export const getBroadcastAnalytics = asyncHandler(async (_req, res) => {
  const [recordings, scheduledCount, liveCount, chatStats] = await Promise.all([
    Broadcast.find({ status: 'RECORDED' }).sort({ endedAt: -1, createdAt: -1 }).limit(100).lean(),
    Broadcast.countDocuments({ status: 'SCHEDULED' }),
    Broadcast.countDocuments({ isLive: true, status: 'LIVE' }),
    BroadcastChat.aggregate([
      {
        $group: {
          _id: '$isAdminReply',
          count: { $sum: 1 }
        }
      }
    ])
  ]);

  const adminRepliesCount = chatStats.find((s) => s._id === true)?.count || 0;
  const citizenMessagesCount = chatStats.find((s) => s._id === false)?.count || 0;
  const totalViewers = recordings.reduce((acc, r) => acc + (r.peakViewers || r.viewers || 0), 0);

  return sendSuccess(res, {
    message: 'Broadcast stream analytics fetched',
    data: {
      totalRecordings: recordings.length,
      totalScheduled: scheduledCount,
      totalLive: liveCount,
      totalViewers,
      totalChatMessages: adminRepliesCount + citizenMessagesCount,
      adminRepliesCount,
      citizenMessagesCount,
      topStreams: recordings.slice(0, 10).map((r) => ({
        id: String(r._id),
        title: r.title,
        topic: r.topic || 'News',
        viewers: r.peakViewers || r.viewers || 0,
        chats: r.chatMessagesCount || 0,
        duration: r.duration || '00:00',
        recordingUrl: r.recordingUrl || r.videoUrl
      }))
    }
  });
});

export const deleteBroadcast = asyncHandler(async (req, res) => {
  const item = await Broadcast.findByIdAndDelete(req.params.id);
  if (!item) throw new NotFoundError('Broadcast session not found');
  await BroadcastChat.deleteMany({ broadcastId: req.params.id });
  await clearBroadcastCaches();
  emitSocketEvent('public', 'broadcast:updated', { deletedId: req.params.id });
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BROADCAST_DELETED',
    resourceType: 'BROADCAST',
    resourceId: req.params.id,
    req
  });
  return sendSuccess(res, { message: 'Broadcast record deleted permanently' });
});

export const listBroadcastChat = asyncHandler(async (req, res) => {
  const broadcast = await Broadcast.findById(req.params.id).select('_id chatEnabled').lean();
  if (!broadcast) throw new NotFoundError('Broadcast not found');

  const messages = await BroadcastChat.find({ broadcastId: req.params.id })
    .sort({ createdAt: 1 })
    .limit(250)
    .lean();

  const formatted = messages.map((m) => ({
    ...m,
    id: String(m._id),
    time: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }));

  return sendSuccess(res, {
    message: 'Broadcast chat history fetched',
    data: formatted
  });
});

export const postBroadcastChat = asyncHandler(async (req, res) => {
  const broadcast = await Broadcast.findById(req.params.id).select('_id chatEnabled').lean();
  if (!broadcast) throw new NotFoundError('Broadcast not found');
  if (broadcast.chatEnabled === false) {
    throw new BadRequestError('Live chat is disabled for this broadcast');
  }

  const isAdmin = Boolean(req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role));
  const authorName =
    req.body.authorName?.trim() ||
    (isAdmin ? `${req.user.fullName} (Now9 Admin)` : req.user?.fullName || 'Citizen Viewer');

  let replyToAuthor = '';
  let replyToSnippet = '';
  if (req.body.replyToId) {
    const parent = await BroadcastChat.findById(req.body.replyToId).select('authorName message').lean();
    if (parent) {
      replyToAuthor = parent.authorName;
      replyToSnippet = String(parent.message || '').slice(0, 80);
    }
  }

  const chatDoc = await BroadcastChat.create({
    broadcastId: broadcast._id,
    userId: req.user?._id || null,
    senderKey: deriveVoterKey({ userId: req.user?._id, req }),
    authorName,
    authorRole: isAdmin ? 'ADMIN' : 'CITIZEN',
    isAdminReply: isAdmin,
    message: req.body.message,
    replyToId: req.body.replyToId || null,
    replyToAuthor,
    replyToSnippet
  });

  await Broadcast.findByIdAndUpdate(broadcast._id, { $inc: { chatMessagesCount: 1 } });
  await cacheStore.clearPrefix('broadcasts:');

  const payload = {
    ...chatDoc.toObject(),
    id: String(chatDoc._id),
    broadcastId: String(broadcast._id),
    time: new Date(chatDoc.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };

  emitSocketEvent(`broadcast:${broadcast._id}`, 'broadcast:chat', payload);
  emitSocketEvent('admin', 'broadcast:chat', payload);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Chat message saved',
    data: payload
  });
});

export const deleteBroadcastChatMessage = asyncHandler(async (req, res) => {
  const deleted = await BroadcastChat.findOneAndDelete({
    _id: req.params.messageId,
    broadcastId: req.params.id
  });
  if (!deleted) throw new NotFoundError('Chat message not found');

  await Broadcast.findByIdAndUpdate(req.params.id, { $inc: { chatMessagesCount: -1 } });
  emitSocketEvent(`broadcast:${req.params.id}`, 'broadcast:chat-deleted', {
    broadcastId: req.params.id,
    messageId: req.params.messageId
  });
  return sendSuccess(res, { message: 'Chat message removed' });
});
