import ExcelJS from 'exceljs';
import { User } from '../models/User.js';
import { Survey } from '../models/Survey.js';
import { SurveyResponse } from '../models/SurveyResponse.js';
import { Poll } from '../models/Poll.js';
import { Vote } from '../models/Vote.js';
import { Ballot } from '../models/Ballot.js';
import { Category } from '../models/Category.js';
import { NewsItem } from '../models/NewsItem.js';
import { JobOffer } from '../models/JobOffer.js';
import { VideoReel } from '../models/VideoReel.js';
import { Broadcast } from '../models/Broadcast.js';
import { AuditLog } from '../models/AuditLog.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { ACCOUNT_STATUS, SURVEY_STATUS } from '../constants/roles.js';
import { parseDateRange } from '../utils/pagination.js';
import { escapeCsvCell } from '../utils/crypto.js';
import { aggregateBallotStandings } from '../controllers/ballot.controller.js';
import { cacheStore } from '../config/redis.js';

export async function getDashboardSummary(query = {}) {
  const dateFilter = parseDateRange(query);
  const cacheKey = `admin:dashboard:${query.range || 'all'}:${query.startDate || ''}:${query.endDate || ''}`;
  return cacheStore.coalesce(cacheKey, 8, async () => computeDashboardSummary(dateFilter));
}

async function computeDashboardSummary(dateFilter) {
  const createdMatch = dateFilter ? { createdAt: dateFilter } : {};

  const [
    userStats,
    surveyStats,
    responseStats,
    pollStats,
    totalVotes,
    totalBallots,
    totalCategories,
    totalNews,
    totalJobs,
    totalVideos,
    totalBroadcasts,
    recentRegistrations,
    recentVotes,
    recentSubmissions,
    recentAuditLogs,
    recentActivities,
    ballotStandings
  ] = await Promise.all([
    User.aggregate([
      { $match: createdMatch },
      { $group: { _id: '$accountStatus', count: { $sum: 1 } } }
    ]),
    Survey.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    SurveyResponse.aggregate([
      { $match: createdMatch },
      { $group: { _id: '$responseStatus', count: { $sum: 1 } } }
    ]),
    Poll.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Vote.countDocuments(createdMatch),
    Ballot.countDocuments(createdMatch),
    Category.countDocuments({ active: true }),
    NewsItem.countDocuments(),
    JobOffer.countDocuments({ isActive: true }),
    VideoReel.countDocuments(),
    Broadcast.countDocuments(),
    User.find().sort({ createdAt: -1 }).limit(5).select('fullName email mobileNumber role accountStatus createdAt').lean(),
    Vote.find().sort({ createdAt: -1 }).limit(5).populate('pollId', 'title').lean(),
    SurveyResponse.find({ responseStatus: 'SUBMITTED' })
      .sort({ submittedAt: -1 })
      .limit(5)
      .populate('surveyId', 'title')
      .lean(),
    AuditLog.find().sort({ createdAt: -1 }).limit(10).populate('actorId', 'fullName email role').lean(),
    CustomerActivity.find().sort({ createdAt: -1 }).limit(20).lean(),
    aggregateBallotStandings()
  ]);

  const userMap = new Map(userStats.map((u) => [u._id, u.count]));
  const totalUsers = [...userMap.values()].reduce((a, b) => a + b, 0);
  const activeUsers = userMap.get(ACCOUNT_STATUS.ACTIVE) || 0;
  const suspendedUsers = userMap.get(ACCOUNT_STATUS.SUSPENDED) || 0;

  const surveyMap = new Map(surveyStats.map((s) => [s._id, s.count]));
  const totalSurveys = [...surveyMap.values()].reduce((a, b) => a + b, 0);

  const respMap = new Map(responseStats.map((r) => [r._id, r.count]));
  const completedResponses = respMap.get('SUBMITTED') || 0;
  const incompleteResponses = respMap.get('IN_PROGRESS') || 0;
  const totalResponses = completedResponses + incompleteResponses;

  const pollMap = new Map(pollStats.map((p) => [p._id, p.count]));
  const totalPolls = [...pollMap.values()].reduce((a, b) => a + b, 0);

  return {
    kpis: {
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalSurveys,
      publishedSurveys: surveyMap.get(SURVEY_STATUS.PUBLISHED) || 0,
      draftSurveys: surveyMap.get(SURVEY_STATUS.DRAFT) || 0,
      scheduledSurveys: surveyMap.get(SURVEY_STATUS.SCHEDULED) || 0,
      completedSurveys: surveyMap.get(SURVEY_STATUS.CLOSED) || 0,
      totalResponses,
      completedResponses,
      incompleteResponses,
      averageSurveyCompletionRate:
        totalResponses > 0 ? Math.round((completedResponses / totalResponses) * 1000) / 10 : 0,
      totalPolls,
      activePolls: pollMap.get(SURVEY_STATUS.PUBLISHED) || 0,
      completedPolls: pollMap.get(SURVEY_STATUS.CLOSED) || 0,
      totalVotes,
      totalBallots,
      totalParticipation: completedResponses + totalVotes + totalBallots,
      totalCategories,
      totalNews,
      totalJobs,
      totalVideos,
      totalBroadcasts
    },
    recentRegistrations,
    recentVotes,
    recentSubmissions,
    recentAuditLogs,
    recentActivities,
    ballotStandings
  };
}

export async function getDetailedAnalytics(query = {}) {
  const cacheKey = `admin:analytics:${query.range || '30d'}:${query.granularity || 'daily'}:${query.timezone || 'Asia/Kolkata'}:${query.startDate || ''}:${query.endDate || ''}`;
  return cacheStore.coalesce(cacheKey, 15, async () => {
    const dateFilter = parseDateRange(query);
    const matchStage = dateFilter ? { createdAt: dateFilter } : {};
    const tz = query.timezone || 'Asia/Kolkata';

    const groupFormat =
      query.granularity === 'yearly'
        ? '%Y'
        : query.granularity === 'monthly'
          ? '%Y-%m'
          : query.granularity === 'weekly'
            ? '%Y-W%V'
            : '%Y-%m-%d';

  const [
    userGrowth,
    responseGrowth,
    pollVoteGrowth,
    ballotGrowth,
    popularSurveys,
    popularPolls,
    categoryEngagement,
    demographicStates,
    demographicAgeGroups
  ] = await Promise.all([
    User.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { $dateToString: { format: groupFormat, date: '$createdAt', timezone: tz } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]),
    SurveyResponse.aggregate([
      { $match: { ...matchStage, responseStatus: 'SUBMITTED' } },
      {
        $group: {
          _id: { $dateToString: { format: groupFormat, date: '$createdAt', timezone: tz } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]),
    Vote.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { $dateToString: { format: groupFormat, date: '$createdAt', timezone: tz } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]),
    Ballot.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { $dateToString: { format: groupFormat, date: '$createdAt', timezone: tz } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]),
    SurveyResponse.aggregate([
      { $match: { responseStatus: 'SUBMITTED' } },
      { $group: { _id: '$surveyId', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'surveys', localField: '_id', foreignField: '_id', as: 'survey' } },
      { $unwind: '$survey' },
      { $project: { _id: 1, title: '$survey.title', slug: '$survey.slug', responses: '$count' } }
    ]),
    Poll.find({ status: SURVEY_STATUS.PUBLISHED }).sort({ totalVotes: -1 }).limit(5).select('title slug totalVotes').lean(),
    Survey.aggregate([
      { $group: { _id: '$categoryId', surveyCount: { $sum: 1 } } },
      { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' } },
      { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
      { $project: { categoryName: { $ifNull: ['$category.name', 'Uncategorized'] }, surveyCount: 1 } }
    ]),
    // Suppress demographic groups with < 5 entries for privacy
    User.aggregate([
      { $match: { 'optionalDemographics.consentGiven': true, 'optionalDemographics.state': { $ne: '' } } },
      { $group: { _id: '$optionalDemographics.state', count: { $sum: 1 } } },
      { $match: { count: { $gte: 5 } } },
      { $sort: { count: -1 } }
    ]),
    User.aggregate([
      { $match: { 'optionalDemographics.consentGiven': true, 'optionalDemographics.ageGroup': { $ne: '' } } },
      { $group: { _id: '$optionalDemographics.ageGroup', count: { $sum: 1 } } },
      { $match: { count: { $gte: 5 } } },
      { $sort: { _id: 1 } }
    ])
  ]);

  return {
    growth: {
      users: userGrowth.map((r) => ({ period: r._id, count: r.count })),
      surveyResponses: responseGrowth.map((r) => ({ period: r._id, count: r.count })),
      pollVotes: pollVoteGrowth.map((r) => ({ period: r._id, count: r.count })),
      ballots: ballotGrowth.map((r) => ({ period: r._id, count: r.count }))
    },
    popularSurveys,
    popularPolls,
    categoryEngagement,
      demographics: {
        byState: demographicStates.map((d) => ({ state: d._id, count: d.count })),
        byAgeGroup: demographicAgeGroups.map((d) => ({ ageGroup: d._id, count: d.count }))
      }
    };
  });
}

export async function generatePlatformReport({ format = 'csv', type = 'ballots' }) {
  let headers = [];
  let rows = [];

  if (type === 'users') {
    const users = await User.find()
      .sort({ createdAt: -1 })
      .limit(5000)
      .select('fullName role accountStatus createdAt')
      .lean();
    headers = ['UserID', 'FullName', 'Role', 'Status', 'CreatedAt'];
    rows = users.map((u) => [
      String(u._id),
      u.fullName,
      u.role,
      u.accountStatus,
      u.createdAt ? new Date(u.createdAt).toISOString() : ''
    ]);
  } else {
    const ballots = await Ballot.find()
      .sort({ createdAt: -1 })
      .limit(5000)
      .select('ballotCode constituency district state partyName candidateName createdAt')
      .lean();
    headers = ['BallotCode', 'Constituency', 'District', 'State', 'Party', 'Candidate', 'Timestamp'];
    rows = ballots.map((b) => [
      b.ballotCode,
      b.constituency,
      b.district,
      b.state,
      b.partyName,
      b.candidateName,
      b.createdAt ? new Date(b.createdAt).toISOString() : ''
    ]);
  }

  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('NOW9 Report');
    sheet.addRow(headers);
    for (const row of rows) {
      sheet.addRow(
        row.map((cell) => {
          const s = String(cell ?? '');
          return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
        })
      );
    }
    const buffer = await workbook.xlsx.writeBuffer();
    return {
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `now9-${type}-report.xlsx`,
      body: Buffer.from(buffer)
    };
  }

  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
  return {
    contentType: 'text/csv; charset=utf-8',
    filename: `now9-${type}-report.csv`,
    body: csv
  };
}
