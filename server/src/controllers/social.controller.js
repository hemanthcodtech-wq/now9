import { z } from 'zod';
import { SocialPost, SOCIAL_POST_TYPES } from '../models/SocialPost.js';
import { SocialFollow } from '../models/SocialFollow.js';
import { VideoReel } from '../models/VideoReel.js';
import { Reaction } from '../models/Reaction.js';
import { Comment } from '../models/Comment.js';
import { Bookmark } from '../models/Bookmark.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { MODERATION_STATUS, ROLES } from '../constants/roles.js';
import { env } from '../config/env.js';
import { cacheStore } from '../config/redis.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { buildSafeRegex, parsePagination } from '../utils/pagination.js';
import { deriveVoterKey } from '../utils/crypto.js';
import { selectTopK } from '../utils/dsaSearch.js';
import { emitSocketEvent } from '../sockets/index.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/ApiError.js';

const SOCIAL_CACHE_PREFIXES = ['social:', 'admin:dashboard:'];

async function clearSocialCaches() {
  await Promise.all(SOCIAL_CACHE_PREFIXES.map((p) => cacheStore.clearPrefix(p)));
}

function normalizeHandle(raw = '', fallbackName = 'citizen') {
  const cleaned = String(raw || fallbackName || 'citizen')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `@${cleaned || 'citizen'}`;
}

function extractHashtags(text = '', provided = []) {
  const tags = new Set(
    (Array.isArray(provided) ? provided : [])
      .map((t) => String(t).trim().replace(/^#/, '').toLowerCase())
      .filter(Boolean)
  );
  const matches = String(text || '').match(/#([a-zA-Z0-9_\u0C00-\u0C7F]+)/g) || [];
  for (const m of matches) {
    tags.add(m.slice(1).toLowerCase());
  }
  return Array.from(tags).slice(0, 15);
}

function getActorKey(req) {
  return deriveVoterKey({ userId: req.user?._id, req });
}

function getOwnerBookmarkKey(req) {
  return req.user?._id ? `user:${req.user._id}` : `voter:${deriveVoterKey({ userId: null, req })}`;
}

function formatRelativeTime(dateInput) {
  const ts = new Date(dateInput || Date.now()).getTime();
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function mapVideoReelToSocialPost(v) {
  const isShort = v.duration && /^0:([0-5]\d)$/.test(String(v.duration).trim());
  return {
    _id: v._id,
    id: String(v._id),
    sourceModel: 'VideoReel',
    postType: isShort ? SOCIAL_POST_TYPES.SHORT : SOCIAL_POST_TYPES.REEL,
    title: v.title,
    caption: v.caption || v.title,
    authorName: v.authorName || 'Citizen Voice',
    authorHandle: normalizeHandle(v.authorHandle, v.authorName),
    authorAvatar: '',
    authorRole: v.role || 'Citizen',
    isVerified: v.isUserUpload === false,
    category: v.category || 'Public',
    hashtags: [],
    location: v.location || v.district || 'Telangana & AP',
    district: v.district || 'Hyderabad',
    mediaUrls: [],
    videoUrl: v.videoUrl,
    thumbnailUrl: v.thumbnailUrl || '/assets/news_debate_studio.jpg',
    duration: v.duration || '0:45',
    aspectRatio: '9:16',
    audioTrack: 'Original Audio • Common Talks',
    isLive: false,
    castMode: 'NONE',
    likesCount: v.likes || 0,
    commentsCount: 0,
    sharesCount: 0,
    savesCount: 0,
    viewsCount: v.views || 0,
    createdAt: v.createdAt,
    timeLabel: formatRelativeTime(v.createdAt)
  };
}

let seedCheckPromise = null;
async function ensureInitialSocialSeed() {
  if (env.NODE_ENV === 'test') return;
  if (seedCheckPromise) return seedCheckPromise;

  seedCheckPromise = (async () => {
    try {
      const existingCount = await SocialPost.estimatedDocumentCount();
      if (existingCount > 0) return;

      const future24h = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await SocialPost.insertMany([
        {
          postType: SOCIAL_POST_TYPES.STATUS,
          title: 'Morning Mandal Update',
          caption: 'Irrigation canal water released across Nalgonda belt today! 🌾💧',
          statusText: '🌾 Irrigation canal water released across Nalgonda belt! Farmers happy with early Kharif inflow. #Farmers #Telangana',
          statusBg: 'from-emerald-600 via-teal-600 to-amber-500',
          authorName: 'Ramesh Goud',
          authorHandle: '@ramesh_kisan',
          authorRole: 'Farmers',
          isVerified: true,
          category: 'Farmers',
          location: 'Miryalaguda, Nalgonda',
          district: 'Nalgonda',
          expiresAt: future24h,
          viewsCount: 412,
          likesCount: 68
        },
        {
          postType: SOCIAL_POST_TYPES.STATUS,
          title: 'Campus Job Drive Live',
          caption: 'Mega IT & Core Engineering recruitment fair at JNTU Hyderabad!',
          statusText: '🎓 45+ companies hiring today at JNTU Campus Drive! Bring 3 resumes & ID card. #Students #TelanganaJobs',
          statusBg: 'from-indigo-600 via-purple-600 to-pink-500',
          authorName: 'Ananya Reddy',
          authorHandle: '@ananya_campus',
          authorRole: 'Students',
          isVerified: true,
          category: 'Students',
          location: 'Kukatpally, Hyderabad',
          district: 'Hyderabad',
          expiresAt: future24h,
          viewsCount: 685,
          likesCount: 114
        },
        {
          postType: SOCIAL_POST_TYPES.STATUS,
          title: 'Civic Metro Expansion',
          caption: 'Airport Metro Express pillar work progressing fast near Shamshabad.',
          statusText: '🚇 Airport Express Metro viaduct testing starts this month — faster commute for South Hyderabad! #Civic #Hyderabad',
          statusBg: 'from-amber-500 via-orange-600 to-rose-600',
          authorName: 'Karthik Varma',
          authorHandle: '@karthik_civic',
          authorRole: 'Civic',
          isVerified: true,
          category: 'Civic',
          location: 'Shamshabad, Rangareddy',
          district: 'Rangareddy',
          expiresAt: future24h,
          viewsCount: 530,
          likesCount: 92
        },
        {
          postType: SOCIAL_POST_TYPES.POST,
          title: 'Rythu Bazaar Direct Harvest Stall',
          caption: 'Organic millet & paddy farmers from Warangal connecting directly with city families without middlemen margins. What should our state MSP support focus on next? #Farmers #CommonTalks #Telangana',
          authorName: 'Srinivas Rao',
          authorHandle: '@srinivas_rythu',
          authorRole: 'Farmers',
          isVerified: true,
          category: 'Farmers',
          hashtags: ['farmers', 'commontalks', 'telangana'],
          location: 'Hanamkonda, Warangal',
          district: 'Warangal',
          mediaUrls: ['/assets/news_debate_studio.jpg'],
          aspectRatio: '4:5',
          likesCount: 284,
          commentsCount: 2,
          sharesCount: 41,
          savesCount: 53,
          viewsCount: 1840
        },
        {
          postType: SOCIAL_POST_TYPES.REEL,
          title: 'Youth Skill Hub & Tech Corridor Voices',
          caption: 'Engineering graduates share honest thoughts on Tier-2 IT hubs in Vijayawada, Visakhapatnam & Warangal. Drop your city opinion below! #Students #YouthJobs #AP #Telangana',
          authorName: 'Divya Sharma',
          authorHandle: '@divya_youth',
          authorRole: 'Students',
          isVerified: true,
          category: 'Students',
          hashtags: ['students', 'youthjobs', 'commontalks'],
          location: 'Madhapur, Hyderabad',
          district: 'Hyderabad',
          videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4',
          thumbnailUrl: '/assets/news_debate_studio.jpg',
          duration: '0:52',
          aspectRatio: '9:16',
          audioTrack: 'Now9 Youth Beat • Original Mix',
          likesCount: 418,
          commentsCount: 1,
          sharesCount: 64,
          savesCount: 89,
          viewsCount: 3420
        },
        {
          postType: SOCIAL_POST_TYPES.SHORT,
          title: '60s Civic Reality: Ward Water Supply',
          caption: 'Quick 30-second ground report on newly upgraded drinking water pipelines in Guntur East Ward 14. Clean pressure since 6 AM! #Civic #Guntur #Short',
          authorName: 'Lakshmi Narayana',
          authorHandle: '@lakshmi_civic',
          authorRole: 'Civic',
          isVerified: false,
          category: 'Civic',
          hashtags: ['civic', 'guntur', 'short'],
          location: 'Arundelpet, Guntur',
          district: 'Guntur',
          videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4',
          thumbnailUrl: '/assets/news_debate_studio.jpg',
          duration: '0:28',
          aspectRatio: '9:16',
          audioTrack: 'Ground Report Audio • Live',
          likesCount: 196,
          commentsCount: 0,
          sharesCount: 22,
          savesCount: 31,
          viewsCount: 1510
        },
        {
          postType: SOCIAL_POST_TYPES.POST,
          title: 'Women Self-Help Digital Bazaar',
          caption: 'Over 1,200 SHG artisans across Kurnool & Tirupati launched QR storefronts this week — empowering rural women entrepreneurs! 🙌✨ #Women #SelfHelp #AndhraPradesh',
          authorName: 'Padmavathi Devi',
          authorHandle: '@padma_shg',
          authorRole: 'Women',
          isVerified: true,
          category: 'Women',
          hashtags: ['women', 'selfhelp', 'andhrapradesh'],
          location: 'Kurnool Town, Kurnool',
          district: 'Kurnool',
          mediaUrls: ['/assets/news_debate_studio.jpg'],
          aspectRatio: '1:1',
          likesCount: 349,
          commentsCount: 0,
          sharesCount: 57,
          savesCount: 78,
          viewsCount: 2190
        }
      ]);
    } catch {
      // Non-fatal on startup race
    }
  })().finally(() => {
    seedCheckPromise = null;
  });

  return seedCheckPromise;
}

// O(1) per-post personalization using parallel $in batch queries (zero N+1 queries)
async function enrichPostsForViewer(items, req) {
  if (!items || items.length === 0) return [];
  const voterKey = getActorKey(req);
  const bookmarkKey = getOwnerBookmarkKey(req);

  const ids = items.map((p) => String(p._id || p.id));
  const handles = Array.from(new Set(items.map((p) => normalizeHandle(p.authorHandle, p.authorName))));

  const [reactions, bookmarks, follows] = await Promise.all([
    Reaction.find({
      voterKey,
      resourceType: { $in: ['SOCIAL_POST', 'VIDEO'] },
      resourceId: { $in: ids }
    })
      .select('resourceId')
      .lean(),
    Bookmark.find({
      $or: [
        ...(req.user?._id ? [{ userId: req.user._id }] : []),
        { ownerKey: bookmarkKey }
      ],
      resourceType: { $in: ['SOCIAL_POST', 'VIDEO'] },
      resourceId: { $in: ids }
    })
      .select('resourceId')
      .lean(),
    SocialFollow.find({
      followerKey: voterKey,
      targetHandle: { $in: handles }
    })
      .select('targetHandle')
      .lean()
  ]);

  const likedSet = new Set(reactions.map((r) => String(r.resourceId)));
  const savedSet = new Set(bookmarks.map((b) => String(b.resourceId)));
  const followSet = new Set(follows.map((f) => f.targetHandle));

  return items.map((item) => {
    const idStr = String(item._id || item.id);
    const handle = normalizeHandle(item.authorHandle, item.authorName);
    const isOwner =
      (req.user?._id && item.authorId && String(item.authorId) === String(req.user._id)) ||
      (item.authorKey && item.authorKey === voterKey);

    return {
      ...item,
      id: idStr,
      authorHandle: handle,
      timeLabel: item.timeLabel || formatRelativeTime(item.createdAt),
      hasLiked: likedSet.has(idStr),
      hasSaved: savedSet.has(idStr),
      isFollowing: followSet.has(handle),
      canDelete: Boolean(
        isOwner || (req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role))
      )
    };
  });
}

export const createSocialPostSchema = {
  body: z.object({
    postType: z
      .enum([
        SOCIAL_POST_TYPES.POST,
        SOCIAL_POST_TYPES.REEL,
        SOCIAL_POST_TYPES.SHORT,
        SOCIAL_POST_TYPES.STATUS,
        SOCIAL_POST_TYPES.LIVE
      ])
      .default(SOCIAL_POST_TYPES.POST),
    title: z.string().trim().max(250).optional(),
    caption: z.string().trim().max(2200).optional(),
    authorName: z.string().trim().max(100).optional(),
    authorHandle: z.string().trim().max(80).optional(),
    authorAvatar: z.string().max(1000).optional(),
    authorRole: z.string().trim().max(60).optional(),
    category: z.string().trim().max(60).optional(),
    hashtags: z.array(z.string().trim().max(60)).optional(),
    location: z.string().trim().max(150).optional(),
    district: z.string().trim().max(80).optional(),
    mediaUrls: z.array(z.string().min(1)).max(6).optional(),
    videoUrl: z.string().max(2000).optional(),
    thumbnailUrl: z.string().max(2000).optional(),
    duration: z.string().trim().max(20).optional(),
    aspectRatio: z.enum(['1:1', '4:5', '9:16', '16:9']).optional(),
    audioTrack: z.string().trim().max(120).optional(),
    statusBg: z.string().trim().max(120).optional(),
    statusText: z.string().trim().max(500).optional()
  })
};

export const startLiveStreamSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(250),
    caption: z.string().trim().max(1000).optional(),
    authorName: z.string().trim().max(100).optional(),
    authorHandle: z.string().trim().max(80).optional(),
    category: z.string().trim().max(60).optional(),
    location: z.string().trim().max(150).optional(),
    district: z.string().trim().max(80).optional(),
    castMode: z.enum(['IN_APP_LIVE', 'YOUTUBE']).default('IN_APP_LIVE'),
    videoUrl: z.string().max(2000).optional(),
    thumbnailUrl: z.string().max(2000).optional()
  })
};

export const socialCommentSchema = {
  body: z.object({
    authorName: z.string().trim().max(100).optional(),
    content: z.string().trim().min(1).max(1000),
    parentCommentId: z.string().nullable().optional()
  })
};

export const followSchema = {
  body: z.object({
    targetHandle: z.string().trim().min(2).max(80),
    targetName: z.string().trim().max(100).optional()
  })
};

export const getSocialFeed = asyncHandler(async (req, res) => {
  await ensureInitialSocialSeed();

  const tab = String(req.query.tab || 'feed').toLowerCase();
  const category = String(req.query.category || 'All').trim();
  const search = String(req.query.search || '').trim();
  const before = req.query.before ? new Date(req.query.before) : null;
  const { page, limit, skip } = parsePagination({ ...req.query, limit: req.query.limit || 20 }, ['createdAt']);

  if (tab === 'saved') {
    const bookmarkKey = getOwnerBookmarkKey(req);
    const savedRecords = await Bookmark.find({
      $or: [
        ...(req.user?._id ? [{ userId: req.user._id }] : []),
        { ownerKey: bookmarkKey }
      ],
      resourceType: { $in: ['SOCIAL_POST', 'VIDEO'] }
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const postIds = savedRecords.map((b) => b.resourceId);
    const [posts, reels] = await Promise.all([
      SocialPost.find({ _id: { $in: postIds }, moderationStatus: MODERATION_STATUS.APPROVED }).lean().catch(() => []),
      VideoReel.find({ _id: { $in: postIds }, moderationStatus: MODERATION_STATUS.APPROVED }).lean().catch(() => [])
    ]);
    const unified = [
      ...posts.map((p) => ({ ...p, sourceModel: 'SocialPost' })),
      ...reels.map(mapVideoReelToSocialPost)
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const enriched = await enrichPostsForViewer(unified, req);
    return sendPaginated(res, { message: 'Saved social collection fetched', data: enriched, page: 1, limit, total: enriched.length });
  }

  let followingHandles = null;
  if (tab === 'following') {
    const voterKey = getActorKey(req);
    const followRows = await SocialFollow.find({ followerKey: voterKey }).select('targetHandle').lean();
    followingHandles = followRows.map((f) => f.targetHandle);
    if (followingHandles.length === 0) {
      return sendPaginated(res, { message: 'Following feed empty', data: [], page, limit, total: 0 });
    }
  }

  const cacheKey = `social:feed:${tab}:${category}:${search}:${before ? before.toISOString() : 'latest'}:${page}:${limit}:${followingHandles ? followingHandles.join(',') : 'all'}`;

  const baseResult = await cacheStore.coalesce(cacheKey, 15, async () => {
    const filter = { moderationStatus: MODERATION_STATUS.APPROVED };

    if (tab === 'reels') {
      filter.postType = SOCIAL_POST_TYPES.REEL;
    } else if (tab === 'shorts') {
      filter.postType = SOCIAL_POST_TYPES.SHORT;
    } else if (tab === 'live') {
      filter.postType = SOCIAL_POST_TYPES.LIVE;
      filter.isLive = true;
    } else if (tab === 'explore') {
      filter.postType = { $in: [SOCIAL_POST_TYPES.POST, SOCIAL_POST_TYPES.REEL, SOCIAL_POST_TYPES.SHORT] };
    } else {
      // 'feed' and 'following': Posts, Reels, Shorts, and active Live streams
      filter.$or = [
        { postType: { $in: [SOCIAL_POST_TYPES.POST, SOCIAL_POST_TYPES.REEL, SOCIAL_POST_TYPES.SHORT] } },
        { postType: SOCIAL_POST_TYPES.LIVE, isLive: true }
      ];
    }

    if (category && category !== 'All') {
      filter.category = category;
    }

    if (followingHandles) {
      filter.authorHandle = { $in: followingHandles };
    }

    if (before && !Number.isNaN(before.getTime())) {
      filter.createdAt = { $lt: before };
    }

    const searchRegex = buildSafeRegex(search);
    if (searchRegex) {
      const searchConditions = [
        { title: searchRegex },
        { caption: searchRegex },
        { authorName: searchRegex },
        { authorHandle: searchRegex },
        { district: searchRegex },
        { hashtags: searchRegex }
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConditions }];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    if (tab === 'explore') {
      const candidatePool = await SocialPost.find(filter)
        .sort({ createdAt: -1 })
        .limit(120)
        .lean();

      const now = Date.now();
      const topRanked = selectTopK(candidatePool, limit, (p) => {
        const ageHours = Math.max(1, (now - new Date(p.createdAt).getTime()) / (1000 * 3600));
        const engagement = (p.likesCount || 0) * 3 + (p.commentsCount || 0) * 4 + (p.sharesCount || 0) * 5 + (p.viewsCount || 0) * 0.2;
        return engagement / Math.pow(ageHours + 2, 0.8);
      });
      return {
        items: topRanked.map((p) => ({ ...p, sourceModel: 'SocialPost' })),
        total: candidatePool.length
      };
    }

    const [socialItems, socialTotal] = await Promise.all([
      SocialPost.find(filter)
        .sort({ isLive: -1, createdAt: -1 })
        .skip(before ? 0 : skip)
        .limit(limit)
        .lean(),
      SocialPost.countDocuments(filter)
    ]);

    let merged = socialItems.map((p) => ({ ...p, sourceModel: 'SocialPost' }));

    // Bridge Admin / Citizen VideoReel uploads into Feed & Reels automatically on page 1
    if (['feed', 'reels'].includes(tab) && page === 1 && !before && !followingHandles) {
      const reelFilter = { moderationStatus: MODERATION_STATUS.APPROVED };
      if (category && category !== 'All') reelFilter.category = category;
      if (searchRegex) {
        reelFilter.$or = [{ title: searchRegex }, { caption: searchRegex }, { district: searchRegex }];
      }
      const videoReels = await VideoReel.find(reelFilter).sort({ createdAt: -1 }).limit(12).lean();
      merged = [...merged, ...videoReels.map(mapVideoReelToSocialPost)].sort((a, b) => {
        if (Boolean(a.isLive) !== Boolean(b.isLive)) return a.isLive ? -1 : 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
    }

    return {
      items: merged.slice(0, limit),
      total: socialTotal
    };
  });

  const enriched = await enrichPostsForViewer(baseResult.items, req);
  const lastItem = enriched[enriched.length - 1];

  return sendSuccess(res, {
    message: 'Social feed fetched',
    data: enriched,
    meta: {
      page,
      limit,
      total: baseResult.total,
      hasMore: enriched.length >= limit,
      nextCursor: lastItem?.createdAt || null
    }
  });
});

export const getSocialStories = asyncHandler(async (req, res) => {
  await ensureInitialSocialSeed();
  const now = new Date();

  const stories = await cacheStore.coalesce('social:stories:active', 15, async () => {
    return SocialPost.find({
      postType: SOCIAL_POST_TYPES.STATUS,
      moderationStatus: MODERATION_STATUS.APPROVED,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
    })
      .sort({ createdAt: -1 })
      .limit(60)
      .lean();
  });

  // Group stories by authorHandle so each creator is one Instagram Story ring with ordered slides
  const groupedMap = new Map();
  for (const s of stories) {
    const handle = normalizeHandle(s.authorHandle, s.authorName);
    if (!groupedMap.has(handle)) {
      groupedMap.set(handle, {
        authorName: s.authorName,
        authorHandle: handle,
        authorAvatar: s.authorAvatar || '',
        authorRole: s.authorRole || 'Citizen',
        isVerified: Boolean(s.isVerified),
        location: s.location || s.district || 'Telangana',
        latestAt: s.createdAt,
        slides: []
      });
    }
    groupedMap.get(handle).slides.push({
      id: String(s._id),
      title: s.title,
      statusText: s.statusText || s.caption,
      statusBg: s.statusBg || 'from-amber-500 via-rose-500 to-purple-600',
      mediaUrl: s.mediaUrls?.[0] || '',
      videoUrl: s.videoUrl || '',
      viewsCount: s.viewsCount || 0,
      likesCount: s.likesCount || 0,
      createdAt: s.createdAt,
      timeLabel: formatRelativeTime(s.createdAt)
    });
  }

  return sendSuccess(res, {
    message: 'Active 24h statuses fetched',
    data: Array.from(groupedMap.values())
  });
});

export const getActiveLiveStreams = asyncHandler(async (_req, res) => {
  const liveStreams = await cacheStore.coalesce('social:live:active', 10, async () => {
    return SocialPost.find({
      postType: SOCIAL_POST_TYPES.LIVE,
      isLive: true,
      moderationStatus: MODERATION_STATUS.APPROVED
    })
      .sort({ liveViewersCount: -1, createdAt: -1 })
      .limit(20)
      .lean();
  });

  return sendSuccess(res, {
    message: 'Active citizen live streams fetched',
    data: liveStreams.map((s) => ({
      ...s,
      id: String(s._id),
      timeLabel: formatRelativeTime(s.createdAt)
    }))
  });
});

export const getCreatorProfile = asyncHandler(async (req, res) => {
  const handle = normalizeHandle(decodeURIComponent(req.params.handle || ''));
  const voterKey = getActorKey(req);

  const [posts, followersCount, followingCount, followDoc] = await Promise.all([
    SocialPost.find({
      authorHandle: handle,
      moderationStatus: MODERATION_STATUS.APPROVED,
      postType: { $in: [SOCIAL_POST_TYPES.POST, SOCIAL_POST_TYPES.REEL, SOCIAL_POST_TYPES.SHORT, SOCIAL_POST_TYPES.LIVE] }
    })
      .sort({ createdAt: -1 })
      .limit(60)
      .lean(),
    SocialFollow.countDocuments({ targetHandle: handle }),
    SocialFollow.countDocuments({ followerKey: voterKey }),
    SocialFollow.findOne({ followerKey: voterKey, targetHandle: handle }).lean()
  ]);

  const enrichedPosts = await enrichPostsForViewer(posts, req);
  const sample = posts[0];
  const totalLikes = posts.reduce((sum, p) => sum + (p.likesCount || 0), 0);

  return sendSuccess(res, {
    message: 'Creator profile fetched',
    data: {
      authorName: sample?.authorName || handle.replace('@', ''),
      authorHandle: handle,
      authorAvatar: sample?.authorAvatar || '',
      authorRole: sample?.authorRole || 'Citizen Creator',
      isVerified: Boolean(sample?.isVerified),
      location: sample?.location || 'Telangana & Andhra Pradesh',
      followersCount,
      followingCount,
      postsCount: enrichedPosts.length,
      totalLikes,
      isFollowing: Boolean(followDoc),
      posts: enrichedPosts
    }
  });
});

export const createSocialPost = asyncHandler(async (req, res) => {
  const { postType, mediaUrls = [], videoUrl = '', statusText = '', caption = '', title = '' } = req.body;

  if (postType === SOCIAL_POST_TYPES.POST && mediaUrls.length === 0 && !caption.trim() && !videoUrl.trim()) {
    throw new BadRequestError('Post requires text caption or at least one image/video');
  }
  if ([SOCIAL_POST_TYPES.REEL, SOCIAL_POST_TYPES.SHORT].includes(postType) && !videoUrl.trim()) {
    throw new BadRequestError(`${postType === SOCIAL_POST_TYPES.REEL ? 'Reel' : 'Short'} requires a video file or YouTube URL`);
  }
  if (postType === SOCIAL_POST_TYPES.STATUS && !statusText.trim() && mediaUrls.length === 0 && !videoUrl.trim() && !caption.trim()) {
    throw new BadRequestError('Status requires text, photo, or video');
  }

  const voterKey = getActorKey(req);
  const authorName = req.body.authorName?.trim() || req.user?.fullName || 'Citizen Voice';
  const authorHandle = normalizeHandle(req.body.authorHandle, authorName);
  const expiresAt = postType === SOCIAL_POST_TYPES.STATUS ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null;

  const doc = await SocialPost.create({
    ...req.body,
    postType,
    title: title || caption.split('\n')[0].slice(0, 80) || `${postType} by ${authorName}`,
    caption: caption || statusText,
    statusText: statusText || caption,
    hashtags: extractHashtags(`${caption} ${title}`, req.body.hashtags),
    authorId: req.user?._id || null,
    authorKey: voterKey,
    authorName,
    authorHandle,
    authorAvatar: req.body.authorAvatar || req.user?.profileImage || '',
    authorRole: req.body.authorRole || req.body.category || 'Citizen',
    isVerified: Boolean(req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role)),
    aspectRatio: req.body.aspectRatio || ([SOCIAL_POST_TYPES.REEL, SOCIAL_POST_TYPES.SHORT].includes(postType) ? '9:16' : '4:5'),
    expiresAt,
    moderationStatus: MODERATION_STATUS.APPROVED
  });

  await CustomerActivity.create({
    userId: req.user?._id || null,
    type: 'community',
    title: `Published Instagram ${postType}`,
    detail: `${authorName} (${authorHandle}) posted ${postType}: "${doc.title}"`,
    location: doc.location,
    icon: postType === SOCIAL_POST_TYPES.STATUS ? '✨' : postType === SOCIAL_POST_TYPES.REEL ? '🎬' : '📷',
    badgeColor: 'rose',
    badgeText: `Common Talks ${postType}`
  });

  await clearSocialCaches();

  const payload = {
    ...doc.toObject(),
    id: String(doc._id),
    timeLabel: 'Just now'
  };

  if (postType === SOCIAL_POST_TYPES.STATUS) {
    emitSocketEvent('public', 'social:new-story', payload);
  } else {
    emitSocketEvent('public', 'social:new-post', payload);
  }

  return sendSuccess(res, { statusCode: 201, message: `${postType} published`, data: payload });
});

export const startCitizenLiveStream = asyncHandler(async (req, res) => {
  const voterKey = getActorKey(req);
  const authorName = req.body.authorName?.trim() || req.user?.fullName || 'Citizen Live';
  const authorHandle = normalizeHandle(req.body.authorHandle, authorName);
  const liveRoomId = `live_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const livePost = await SocialPost.create({
    postType: SOCIAL_POST_TYPES.LIVE,
    title: req.body.title,
    caption: req.body.caption || `${authorName} is streaming LIVE on Common Talks!`,
    authorId: req.user?._id || null,
    authorKey: voterKey,
    authorName,
    authorHandle,
    authorAvatar: req.user?.profileImage || '',
    authorRole: 'Live Streamer',
    category: req.body.category || 'Civic',
    location: req.body.location || 'Telangana & AP',
    district: req.body.district || 'Hyderabad',
    videoUrl: req.body.videoUrl || '',
    thumbnailUrl: req.body.thumbnailUrl || '/assets/news_debate_studio.jpg',
    aspectRatio: '9:16',
    isLive: true,
    liveRoomId,
    castMode: req.body.castMode || 'IN_APP_LIVE',
    liveViewersCount: 1,
    moderationStatus: MODERATION_STATUS.APPROVED
  });

  await clearSocialCaches();
  const payload = {
    ...livePost.toObject(),
    id: String(livePost._id),
    timeLabel: 'LIVE NOW'
  };
  emitSocketEvent('public', 'social:live-started', payload);

  return sendSuccess(res, { statusCode: 201, message: 'Live stream started', data: payload });
});

export const endCitizenLiveStream = asyncHandler(async (req, res) => {
  const post = await SocialPost.findById(req.params.id);
  if (!post || post.postType !== SOCIAL_POST_TYPES.LIVE) {
    throw new NotFoundError('Live stream not found');
  }

  const voterKey = getActorKey(req);
  const isOwner =
    (post.authorId && req.user?._id && String(post.authorId) === String(req.user._id)) ||
    (post.authorKey && post.authorKey === voterKey);
  const isAdmin = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role);
  if (!isOwner && !isAdmin) {
    throw new ForbiddenError('Not authorized to end this live stream');
  }

  post.isLive = false;
  post.endedAt = new Date();
  await post.save();
  await clearSocialCaches();

  emitSocketEvent('public', 'social:live-ended', { id: String(post._id), liveRoomId: post.liveRoomId });
  return sendSuccess(res, { message: 'Live stream ended', data: { id: String(post._id), isLive: false } });
});

export const togglePostLike = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const voterKey = getActorKey(req);

  let target = await SocialPost.findById(id);
  let targetModel = 'SocialPost';
  if (!target) {
    target = await VideoReel.findById(id);
    targetModel = 'VideoReel';
  }
  if (!target) throw new NotFoundError('Post not found');

  const resourceType = targetModel === 'SocialPost' ? 'SOCIAL_POST' : 'VIDEO';
  const existing = await Reaction.findOne({ voterKey, resourceType, resourceId: String(target._id) });

  let liked;
  let updatedCount;
  if (existing) {
    await existing.deleteOne();
    if (targetModel === 'SocialPost') {
      const updated = await SocialPost.findByIdAndUpdate(target._id, { $inc: { likesCount: -1 } }, { new: true });
      updatedCount = Math.max(0, updated?.likesCount || 0);
      if (updated && updated.likesCount < 0) {
        await SocialPost.findByIdAndUpdate(target._id, { $set: { likesCount: 0 } });
      }
    } else {
      target.likes = Math.max(0, (target.likes || 0) - 1);
      await target.save();
      updatedCount = target.likes;
    }
    liked = false;
  } else {
    await Reaction.create({
      userId: req.user?._id || null,
      voterKey,
      resourceType,
      resourceId: String(target._id),
      reactionType: 'LIKE'
    });
    if (targetModel === 'SocialPost') {
      const updated = await SocialPost.findByIdAndUpdate(target._id, { $inc: { likesCount: 1 } }, { new: true });
      updatedCount = updated?.likesCount || 1;
    } else {
      target.likes = (target.likes || 0) + 1;
      await target.save();
      updatedCount = target.likes;
    }
    liked = true;
  }

  await clearSocialCaches();
  emitSocketEvent('public', 'social:post-liked', {
    id: String(target._id),
    likesCount: updatedCount
  });

  return sendSuccess(res, {
    message: liked ? 'Post liked' : 'Like removed',
    data: { id: String(target._id), likesCount: updatedCount, hasLiked: liked }
  });
});

export const togglePostSave = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const bookmarkKey = getOwnerBookmarkKey(req);

  let target = await SocialPost.findById(id);
  let resourceType = 'SOCIAL_POST';
  if (!target) {
    target = await VideoReel.findById(id);
    resourceType = 'VIDEO';
  }
  if (!target) throw new NotFoundError('Post not found');

  const existing = await Bookmark.findOne({
    $or: [
      ...(req.user?._id ? [{ userId: req.user._id }] : []),
      { ownerKey: bookmarkKey }
    ],
    resourceType,
    resourceId: String(target._id)
  });

  let saved;
  if (existing) {
    await existing.deleteOne();
    if (resourceType === 'SOCIAL_POST') {
      await SocialPost.findByIdAndUpdate(target._id, { $inc: { savesCount: -1 } });
    }
    saved = false;
  } else {
    const createPayload = {
      ownerKey: bookmarkKey,
      resourceType,
      resourceId: String(target._id)
    };
    if (req.user?._id) {
      createPayload.userId = req.user._id;
    }
    await Bookmark.create(createPayload);
    if (resourceType === 'SOCIAL_POST') {
      await SocialPost.findByIdAndUpdate(target._id, { $inc: { savesCount: 1 } });
    }
    saved = true;
  }

  await clearSocialCaches();
  return sendSuccess(res, {
    message: saved ? 'Saved to collection' : 'Removed from saved',
    data: { id: String(target._id), hasSaved: saved }
  });
});

export const trackPostView = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const updated =
    (await SocialPost.findByIdAndUpdate(id, { $inc: { viewsCount: 1 } }, { new: true }).select('viewsCount').lean()) ||
    (await VideoReel.findByIdAndUpdate(id, { $inc: { views: 1 } }, { new: true }).select('views').lean());

  if (!updated) throw new NotFoundError('Post not found');
  return sendSuccess(res, {
    data: { id, viewsCount: updated.viewsCount ?? updated.views ?? 1 }
  });
});

export const trackPostShare = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const updated = await SocialPost.findByIdAndUpdate(
    id,
    { $inc: { sharesCount: 1 } },
    { new: true }
  )
    .select('sharesCount')
    .lean();
  return sendSuccess(res, {
    data: { id, sharesCount: updated?.sharesCount ?? 1 }
  });
});

export const listPostComments = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const comments = await Comment.find({
    resourceType: { $in: ['SOCIAL_POST', 'VIDEO'] },
    resourceId: String(id),
    moderationStatus: MODERATION_STATUS.APPROVED
  })
    .sort({ createdAt: 1 })
    .limit(100)
    .lean();

  const formatted = comments.map((c) => ({
    id: String(c._id),
    parentCommentId: c.parentCommentId ? String(c.parentCommentId) : null,
    user: c.authorName || 'Citizen',
    text: c.content,
    time: formatRelativeTime(c.createdAt)
  }));

  return sendSuccess(res, { data: formatted });
});

export const addPostComment = asyncHandler(async (req, res) => {
  const id = req.params.id;
  let target = await SocialPost.findById(id);
  let resourceType = 'SOCIAL_POST';
  if (!target) {
    target = await VideoReel.findById(id);
    resourceType = 'VIDEO';
  }
  if (!target) throw new NotFoundError('Post not found');

  const authorName = req.body.authorName?.trim() || req.user?.fullName || 'Citizen Voice';
  const comment = await Comment.create({
    userId: req.user?._id || null,
    authorName,
    resourceType,
    resourceId: String(target._id),
    parentCommentId: req.body.parentCommentId || null,
    content: req.body.content,
    moderationStatus: MODERATION_STATUS.APPROVED
  });

  let commentsCount = null;
  if (resourceType === 'SOCIAL_POST') {
    const updated = await SocialPost.findByIdAndUpdate(
      target._id,
      { $inc: { commentsCount: 1 } },
      { new: true }
    );
    commentsCount = updated?.commentsCount ?? 1;
  }

  await clearSocialCaches();
  const payload = {
    id: String(comment._id),
    postId: String(target._id),
    parentCommentId: comment.parentCommentId ? String(comment.parentCommentId) : null,
    user: authorName,
    text: comment.content,
    time: 'Just now',
    commentsCount
  };
  emitSocketEvent('public', 'social:new-comment', payload);

  return sendSuccess(res, { statusCode: 201, message: 'Comment added', data: payload });
});

export const toggleFollow = asyncHandler(async (req, res) => {
  const followerKey = getActorKey(req);
  const targetHandle = normalizeHandle(req.body.targetHandle);

  const existing = await SocialFollow.findOne({ followerKey, targetHandle });
  let isFollowing;
  if (existing) {
    await existing.deleteOne();
    isFollowing = false;
  } else {
    await SocialFollow.create({
      followerKey,
      followerUserId: req.user?._id || null,
      targetHandle,
      targetName: req.body.targetName || targetHandle
    });
    isFollowing = true;
  }

  const followersCount = await SocialFollow.countDocuments({ targetHandle });
  return sendSuccess(res, {
    message: isFollowing ? `Following ${targetHandle}` : `Unfollowed ${targetHandle}`,
    data: { targetHandle, isFollowing, followersCount }
  });
});

export const deleteSocialPost = asyncHandler(async (req, res) => {
  const post = await SocialPost.findById(req.params.id);
  if (!post) throw new NotFoundError('Post not found');

  const voterKey = getActorKey(req);
  const isOwner =
    (post.authorId && req.user?._id && String(post.authorId) === String(req.user._id)) ||
    (post.authorKey && post.authorKey === voterKey);
  const isAdmin = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role);
  if (!isOwner && !isAdmin) {
    throw new ForbiddenError('Not authorized to delete this post');
  }

  const idStr = String(post._id);
  await Promise.all([
    post.deleteOne(),
    Comment.deleteMany({ resourceType: 'SOCIAL_POST', resourceId: idStr }),
    Reaction.deleteMany({ resourceType: 'SOCIAL_POST', resourceId: idStr }),
    Bookmark.deleteMany({ resourceType: 'SOCIAL_POST', resourceId: idStr })
  ]);
  await clearSocialCaches();
  emitSocketEvent('public', 'social:post-deleted', { id: idStr });

  return sendSuccess(res, { message: 'Post deleted' });
});
