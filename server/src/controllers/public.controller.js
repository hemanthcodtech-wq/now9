import { z } from 'zod';
import { Banner } from '../models/Banner.js';
import { Category } from '../models/Category.js';
import { Survey } from '../models/Survey.js';
import { Poll } from '../models/Poll.js';
import { NewsItem } from '../models/NewsItem.js';
import { Broadcast } from '../models/Broadcast.js';
import { Vote } from '../models/Vote.js';
import { Ballot } from '../models/Ballot.js';
import { SurveyResponse } from '../models/SurveyResponse.js';
import { SiteSetting } from '../models/SiteSetting.js';
import { ContactMessage } from '../models/ContactMessage.js';
import { CitizenSession } from '../models/CitizenSession.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { SURVEY_STATUS } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { buildSafeRegex } from '../utils/pagination.js';
import { emitSocketEvent } from '../sockets/index.js';
import { cacheStore } from '../config/redis.js';

export const contactSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().toLowerCase(),
    phone: z.string().trim().max(20).optional(),
    subject: z.string().trim().min(2).max(200),
    message: z.string().trim().min(5).max(3000)
  })
};

export const citizenSessionSchema = {
  body: z.object({
    constituencyKey: z.string().trim().min(1),
    locality: z.string().trim().optional(),
    assembly: z.string().trim().optional(),
    district: z.string().trim().optional(),
    state: z.string().trim().optional(),
    userPhone: z.string().trim().optional(),
    method: z.string().trim().optional()
  })
};

export const customerActivitySchema = {
  body: z.object({
    type: z.enum(['vote', 'survey', 'boss-house', 'live', 'news', 'location', 'login', 'community', 'general']).default('general'),
    title: z.string().trim().min(1).max(200),
    detail: z.string().trim().max(500).optional(),
    location: z.string().trim().max(150).optional(),
    icon: z.string().max(12).optional(),
    badgeColor: z.string().max(30).optional(),
    badgeText: z.string().max(60).optional(),
    metadata: z.record(z.any()).optional()
  })
};

export const getHomePayload = asyncHandler(async (_req, res) => {
  const payload = await cacheStore.coalesce('public:home', 10, async () => {
    const now = new Date();
    const [
      banners,
      categories,
      featuredSurveys,
      featuredPolls,
      latestNews,
      activeBroadcast,
      scheduledBroadcasts,
      settings,
      stats
    ] = await Promise.all([
      Banner.find({
        active: true,
        $and: [
          { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
          { $or: [{ endDate: null }, { endDate: { $gte: now } }] }
        ]
      })
        .sort({ displayOrder: 1 })
        .select('-__v')
        .lean(),
      Category.find({ active: true }).sort({ displayOrder: 1 }).select('-__v').lean(),
      Survey.find({ status: SURVEY_STATUS.PUBLISHED, visibility: 'PUBLIC', featured: true })
        .sort({ publishedAt: -1 })
        .limit(6)
        .select('title language slug shortDescription coverImage categoryId totalResponses publishedAt featured')
        .lean(),
      Poll.find({ status: SURVEY_STATUS.PUBLISHED, visibility: 'PUBLIC', featured: true })
        .sort({ publishedAt: -1 })
        .limit(6)
        .select('title language slug options totalVotes resultVisibility publishedAt featured')
        .lean(),
      NewsItem.find().sort({ createdAt: -1 }).limit(10).select('-__v').lean(),
      Broadcast.findOne({ isLive: true, status: 'LIVE' }).select('-__v').lean(),
      Broadcast.find({ status: 'SCHEDULED' }).sort({ scheduledStartAt: 1 }).limit(12).select('-__v').lean(),
      SiteSetting.findOne({ key: 'default' }).lean(),
      getPublicStatisticsData()
    ]);

    return {
      banners,
      categories,
      featuredSurveys,
      featuredPolls,
      latestNews,
      activeBroadcast: activeBroadcast || { isLive: false },
      scheduledBroadcasts: scheduledBroadcasts || [],
      settings: sanitizePublicSettings(settings),
      statistics: stats
    };
  });

  return sendSuccess(res, {
    message: 'Home data fetched',
    data: payload
  });
});

async function getPublicStatisticsData() {
  return cacheStore.coalesce('public:stats', 15, async () => {
    const [publishedSurveys, publishedPolls, totalResponses, totalVotes, totalBallots, activeCategories] =
      await Promise.all([
        Survey.countDocuments({ status: SURVEY_STATUS.PUBLISHED, visibility: 'PUBLIC' }),
        Poll.countDocuments({ status: SURVEY_STATUS.PUBLISHED, visibility: 'PUBLIC' }),
        SurveyResponse.countDocuments({ responseStatus: 'SUBMITTED' }),
        Vote.estimatedDocumentCount(),
        Ballot.estimatedDocumentCount(),
        Category.countDocuments({ active: true })
      ]);

    return {
      publishedSurveys,
      publishedPolls,
      totalResponses,
      totalVotes: totalVotes + totalBallots,
      activeCategories
    };
  });
}

function sanitizePublicSettings(settings) {
  if (!settings) {
    return {
      siteName: 'NOW 9',
      logo: '/now9_icon.png',
      favicon: '/now9_icon.png',
      resultsEmbargoActive: true,
      featureFlags: { anonymousVoting: true, commonTalksUploads: true, liveBroadcasts: true, bossOfHouse: true }
    };
  }
  return {
    siteName: settings.siteName,
    logo: settings.logo,
    favicon: settings.favicon,
    resultsEmbargoActive: settings.resultsEmbargoActive,
    contactInformation: settings.contactInformation,
    socialLinks: settings.socialLinks,
    SEOSettings: settings.SEOSettings,
    featureFlags: settings.featureFlags,
    aboutContent: settings.aboutContent,
    privacyPolicy: settings.privacyPolicy,
    termsOfService: settings.termsOfService,
    faqs: settings.faqs,
    announcements: (settings.announcements || []).filter((a) => a.active !== false)
  };
}

export const getPublicStatistics = asyncHandler(async (_req, res) => {
  const stats = await getPublicStatisticsData();
  return sendSuccess(res, { data: stats });
});

export const getPublicSettings = asyncHandler(async (_req, res) => {
  const settings = await SiteSetting.findOne({ key: 'default' }).lean();
  return sendSuccess(res, { data: sanitizePublicSettings(settings) });
});

export const getPublicBanners = asyncHandler(async (_req, res) => {
  const now = new Date();
  const banners = await Banner.find({
    active: true,
    $and: [
      { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $gte: now } }] }
    ]
  })
    .sort({ displayOrder: 1 })
    .lean();
  return sendSuccess(res, { data: banners });
});

export const getPublicCategories = asyncHandler(async (_req, res) => {
  const categories = await Category.find({ active: true }).sort({ displayOrder: 1 }).lean();
  return sendSuccess(res, { data: categories });
});

export const getPublicAnnouncements = asyncHandler(async (_req, res) => {
  const settings = await SiteSetting.findOne({ key: 'default' }).lean();
  const announcements = (settings?.announcements || []).filter((a) => a.active !== false);
  return sendSuccess(res, { data: announcements });
});

export const publicSearch = asyncHandler(async (req, res) => {
  const regex = buildSafeRegex(req.query.q || req.query.search);
  if (!regex) {
    return sendSuccess(res, { data: { surveys: [], polls: [], news: [] } });
  }

  const [surveys, polls, news] = await Promise.all([
    Survey.find({ status: SURVEY_STATUS.PUBLISHED, visibility: 'PUBLIC', title: regex })
      .select('title slug shortDescription totalResponses publishedAt')
      .limit(10)
      .lean(),
    Poll.find({ status: SURVEY_STATUS.PUBLISHED, visibility: 'PUBLIC', title: regex })
      .select('title slug options totalVotes publishedAt')
      .limit(10)
      .lean(),
    NewsItem.find({ title: regex })
      .select('title summary category source thumbnailUrl views createdAt')
      .limit(10)
      .lean()
  ]);

  return sendSuccess(res, { data: { surveys, polls, news } });
});

export const submitContactMessage = asyncHandler(async (req, res) => {
  const msg = await ContactMessage.create(req.body);
  return sendSuccess(res, { statusCode: 201, message: 'Message received. Our team will respond soon.', data: msg });
});

export const recordCitizenSession = asyncHandler(async (req, res) => {
  const session = await CitizenSession.create({
    sessionCode: `SES-${Date.now().toString().slice(-4)}`,
    userId: req.user?._id || null,
    ...req.body,
    loginTime: new Date()
  });

  emitSocketEvent('admin', 'citizen:session', session);
  return sendSuccess(res, { statusCode: 201, message: 'Citizen session synced', data: session });
});

export const recordPublicActivity = asyncHandler(async (req, res) => {
  const activity = await CustomerActivity.create({
    activityCode: `ACT-${Date.now().toString().slice(-5)}`,
    userId: req.user?._id || null,
    ...req.body
  });
  emitSocketEvent('admin', 'citizen:activity', activity);
  return sendSuccess(res, { statusCode: 201, message: 'Activity recorded', data: activity });
});
