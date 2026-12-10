import { z } from 'zod';
import mongoose from 'mongoose';
import { BossContestant } from '../models/BossContestant.js';
import { BossVote } from '../models/BossVote.js';
import { BossTask } from '../models/BossTask.js';
import { BossVideo } from '../models/BossVideo.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { deriveVoterKey } from '../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from '../services/audit.service.js';
import { cacheStore } from '../config/redis.js';

export const createContestantSchema = {
  body: z.object({
    contestantCode: z.string().trim().optional(),
    showId: z.string().trim().optional(),
    name: z.string().trim().min(1).max(100),
    teluguName: z.string().trim().max(100).optional(),
    role: z.string().trim().max(100).optional(),
    status: z.enum(['Safe', 'Nominated', 'Danger Zone', 'Captain', 'Eliminated', 'Winner']).default('Nominated'),
    avatar: z.string().trim().max(20).default('🌟'),
    imageUrl: z.string().trim().max(1000).optional(),
    bio: z.string().trim().max(1000).optional(),
    taskScore: z.number().min(0).optional()
  })
};

export const updateContestantSchema = {
  body: createContestantSchema.body.partial()
};

export const bossVoteSchema = {
  body: z.object({
    contestantId: z.string().min(1),
    anonymousIdentifier: z.string().optional()
  })
};

export const createTaskSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(200),
    teluguTitle: z.string().trim().max(200).optional(),
    language: z.enum(['en', 'te']).optional(),
    description: z.string().trim().max(2000).optional(),
    taskType: z.enum(['CAPTAINCY', 'LUXURY_BUDGET', 'NOMINATION', 'IMMUNITY', 'FINALE', 'DAILY']).default('CAPTAINCY'),
    weekNumber: z.coerce.number().int().min(1).default(1),
    pointsReward: z.coerce.number().int().min(0).max(500).default(25),
    grantsImmunity: z.boolean().default(false),
    grantsCaptaincy: z.boolean().default(false),
    participantCodes: z.array(z.string()).default([]),
    videoUrl: z.string().trim().optional()
  })
};

export const completeTaskSchema = {
  body: z.object({
    winnerContestantId: z.string().min(1)
  })
};

export const createBossVideoSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(250),
    description: z.string().trim().max(1500).optional(),
    language: z.enum(['en', 'te']).optional(),
    videoType: z.enum(['LIVE_STREAM', 'EPISODE', 'TASK_CLIP', 'ELIMINATION', 'PROMO']).default('EPISODE'),
    videoUrl: z.string().trim().min(1),
    thumbnailUrl: z.string().trim().optional(),
    duration: z.string().trim().max(20).optional(),
    isLive: z.boolean().default(false),
    weekNumber: z.coerce.number().int().min(1).default(1)
  })
};

export const eliminateSchema = {
  body: z.object({
    contestantId: z.string().optional(),
    weekNumber: z.coerce.number().int().min(1).default(1)
  })
};

export const crownWinnerSchema = {
  body: z.object({
    contestantId: z.string().optional(),
    title: z.string().trim().max(160).optional()
  })
};

function computeCombinedPerformance(item) {
  const votes = item.votes || 0;
  const taskScore = item.taskScore || 0;
  const tasksWon = item.tasksWon || 0;
  return votes * 2 + taskScore * 3 + tasksWon * 15;
}

async function getFormattedContestants() {
  const list = await BossContestant.find().sort({ displayOrder: 1, createdAt: 1 }).lean();
  const activeList = list.filter((c) => c.status !== 'Eliminated');
  const totalVotes = activeList.reduce((sum, item) => sum + (item.votes || 0), 0);

  return list.map((item) => {
    const votes = item.votes || 0;
    const isEliminated = item.status === 'Eliminated';
    return {
      id: item.contestantCode || String(item._id),
      dbId: item._id,
      contestantCode: item.contestantCode,
      showId: item.showId || '',
      name: item.name,
      teluguName: item.teluguName,
      role: item.role,
      bio: item.bio || '',
      status: item.status,
      avatar: item.avatar,
      imageUrl: item.imageUrl || '',
      votes,
      taskScore: item.taskScore || 0,
      tasksWon: item.tasksWon || 0,
      performanceScore: computeCombinedPerformance(item),
      percent: !isEliminated && totalVotes > 0 ? Math.round((votes / totalVotes) * 1000) / 10 : 0,
      isNominated: !isEliminated && (item.status === 'Nominated' || item.status === 'Danger Zone'),
      eliminatedWeek: item.eliminatedWeek || null,
      eliminatedAt: item.eliminatedAt || null,
      isWinner: Boolean(item.isWinner || item.status === 'Winner'),
      winnerTitle: item.winnerTitle || '',
      crownedAt: item.crownedAt || null
    };
  });
}

async function getFormattedBossState() {
  return cacheStore.coalesce('boss:state', 15, async () => {
    const [contestants, tasks, videos] = await Promise.all([
      getFormattedContestants(),
      BossTask.find().sort({ createdAt: -1 }).limit(30).select('-__v').lean(),
      BossVideo.find().sort({ isLive: -1, createdAt: -1 }).limit(30).select('-__v').lean()
    ]);

    // Single O(n) pass to compute winner & season statistics
    let winner = null;
    let activeCount = 0;
    let eliminatedCount = 0;
    let totalVotes = 0;
    for (const c of contestants) {
      if (c.isWinner) winner = c;
      if (c.status === 'Eliminated') eliminatedCount += 1;
      else activeCount += 1;
      totalVotes += c.votes || 0;
    }

    let completedTasks = 0;
    const mappedTasks = tasks.map((t) => {
      if (t.status === 'COMPLETED') completedTasks += 1;
      return { ...t, id: t.taskCode || String(t._id) };
    });
    const mappedVideos = videos.map((v) => ({ ...v, id: v.videoCode || String(v._id) }));

    return {
      contestants,
      tasks: mappedTasks,
      videos: mappedVideos,
      winner,
      seasonStats: {
        totalContestants: contestants.length,
        activeCount,
        eliminatedCount,
        totalVotes,
        completedTasks
      }
    };
  });
}

async function emitBossSync(state = null) {
  await cacheStore.del('boss:state');
  const payload = state || (await getFormattedBossState());
  emitSocketEvent('public', 'boss:updated', payload);
  emitSocketEvent('admin', 'boss:updated', payload);
  return payload;
}

async function findContestantByAnyId(idOrCode) {
  if (mongoose.Types.ObjectId.isValid(idOrCode)) {
    const byId = await BossContestant.findById(idOrCode);
    if (byId) return byId;
  }
  return BossContestant.findOne({ contestantCode: idOrCode });
}

export const listContestants = asyncHandler(async (_req, res) => {
  const state = await getFormattedBossState();
  return sendSuccess(res, { message: 'Boss of House state fetched', data: state });
});

export const getBossState = asyncHandler(async (_req, res) => {
  const state = await getFormattedBossState();
  return sendSuccess(res, { message: 'Boss of House state fetched', data: state });
});

export const createContestant = asyncHandler(async (req, res) => {
  const isNominated = req.body.status === 'Nominated' || req.body.status === 'Danger Zone';
  const contestant = await BossContestant.create({
    contestantCode: req.body.contestantCode || `h_${Date.now()}`,
    name: req.body.name,
    teluguName: req.body.teluguName || req.body.name,
    role: req.body.role || 'Housemate',
    status: req.body.status || 'Nominated',
    avatar: req.body.avatar || '🌟',
    imageUrl: req.body.imageUrl || '',
    bio: req.body.bio || '',
    taskScore: req.body.taskScore || 0,
    votes: 0,
    isNominated
  });

  const state = await emitBossSync();
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BOSS_CONTESTANT_ADDED',
    resourceType: 'BOSS_CONTESTANT',
    resourceId: contestant._id,
    req
  });

  return sendSuccess(res, { statusCode: 201, message: 'Housemate added', data: { contestant, ...state } });
});

export const updateContestant = asyncHandler(async (req, res) => {
  const contestant = await findContestantByAnyId(req.params.id);
  if (!contestant) throw new NotFoundError('Housemate not found');

  Object.assign(contestant, req.body);
  contestant.isNominated = contestant.status === 'Nominated' || contestant.status === 'Danger Zone';
  if (req.body.status && req.body.status !== 'Eliminated') {
    contestant.eliminatedAt = null;
    contestant.eliminatedWeek = null;
  }
  await contestant.save();

  const state = await emitBossSync();
  return sendSuccess(res, { message: 'Housemate updated', data: { contestant, ...state } });
});

export const deleteContestant = asyncHandler(async (req, res) => {
  const contestant = await findContestantByAnyId(req.params.id);
  if (!contestant) throw new NotFoundError('Housemate not found');
  await contestant.deleteOne();
  await BossVote.deleteMany({ contestantId: contestant._id });

  const state = await emitBossSync();
  return sendSuccess(res, { message: 'Housemate deleted', data: state });
});

export const resetVotes = asyncHandler(async (req, res) => {
  const resetAll = Boolean(req.body?.resetSeason);
  if (resetAll) {
    await BossContestant.updateMany(
      {},
      {
        $set: {
          votes: 0,
          taskScore: 0,
          tasksWon: 0,
          isWinner: false,
          winnerTitle: '',
          crownedAt: null,
          eliminatedWeek: null,
          eliminatedAt: null,
          status: 'Nominated',
          isNominated: true
        }
      }
    );
  } else {
    await BossContestant.updateMany({}, { $set: { votes: 0 } });
  }
  await BossVote.deleteMany({});
  const state = await emitBossSync();
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BOSS_VOTES_RESET',
    resourceType: 'BOSS_CONTESTANT',
    req
  });
  return sendSuccess(res, { message: 'Boss of House votes reset', data: state });
});

export const voteContestant = asyncHandler(async (req, res) => {
  const contestant = await findContestantByAnyId(req.body.contestantId);
  if (!contestant) throw new NotFoundError('Housemate not found');
  if (contestant.status === 'Eliminated') {
    throw new BadRequestError('Cannot vote for an eliminated contestant');
  }

  const voterKey = deriveVoterKey({
    userId: req.user?._id,
    anonymousIdentifier: req.body.anonymousIdentifier,
    req
  });
  const voteDay = new Date().toISOString().slice(0, 10);

  const alreadyVoted = await BossVote.exists({ voterKey, voteDay });
  if (alreadyVoted) {
    throw new ConflictError('You have already voted today and your vote cannot be changed', 'DAILY_VOTE_LIMIT_REACHED');
  }

  try {
    await BossVote.create({
      contestantId: contestant._id,
      userId: req.user?._id || null,
      voterKey,
      voteDay
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new ConflictError('You have already voted today and your vote cannot be changed', 'DAILY_VOTE_LIMIT_REACHED');
    }
    throw err;
  }

  await BossContestant.updateOne({ _id: contestant._id }, { $inc: { votes: 1 } });

  await CustomerActivity.create({
    userId: req.user?._id || null,
    type: 'boss-house',
    title: 'Boss of House Elimination Vote',
    detail: `Citizen voted to save "${contestant.name}" from elimination`,
    location: 'Citizen App (Boss of House)',
    icon: contestant.avatar || '👑',
    badgeColor: 'rose',
    badgeText: 'Boss of House'
  });

  const state = await emitBossSync();
  return sendSuccess(res, { statusCode: 201, message: 'Vote recorded', data: state });
});

export const getMyBossVote = asyncHandler(async (req, res) => {
  const voterKey = deriveVoterKey({ userId: req.user?._id, req });
  const voteDay = new Date().toISOString().slice(0, 10);
  const existing = await BossVote.findOne({ voterKey, voteDay }).lean();
  if (!existing) {
    return sendSuccess(res, { data: { voted: false, vote: null } });
  }
  const contestant = await BossContestant.findById(existing.contestantId)
    .select('contestantCode name teluguName avatar status')
    .lean();
  return sendSuccess(res, {
    data: {
      voted: true,
      vote: {
        contestantId: contestant?.contestantCode || String(existing.contestantId),
        dbId: String(existing.contestantId),
        contestantName: contestant?.name || '',
        voteDay
      }
    }
  });
});

export const createTask = asyncHandler(async (req, res) => {
  const task = await BossTask.create({
    ...req.body,
    taskCode: `btask_${Date.now()}`,
    createdBy: req.user._id
  });

  const state = await emitBossSync();
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BOSS_TASK_CREATED',
    resourceType: 'BOSS_TASK',
    resourceId: task._id,
    metadata: { title: task.title, taskType: task.taskType },
    req
  });

  return sendSuccess(res, { statusCode: 201, message: 'House task created', data: { task, ...state } });
});

export const completeTask = asyncHandler(async (req, res) => {
  const param = req.params.id;
  const task = mongoose.Types.ObjectId.isValid(param)
    ? await BossTask.findById(param)
    : await BossTask.findOne({ taskCode: param });
  if (!task) throw new NotFoundError('Task not found');

  const winner = await findContestantByAnyId(req.body.winnerContestantId);
  if (!winner) throw new NotFoundError('Winning contestant not found');
  if (winner.status === 'Eliminated') {
    throw new BadRequestError('Eliminated contestants cannot win active tasks');
  }

  if (task.status !== 'COMPLETED') {
    winner.taskScore = (winner.taskScore || 0) + (task.pointsReward || 0);
    winner.tasksWon = (winner.tasksWon || 0) + 1;
    if (task.grantsCaptaincy) {
      await BossContestant.updateMany({ status: 'Captain' }, { $set: { status: 'Safe', isNominated: false } });
      winner.status = 'Captain';
      winner.isNominated = false;
    } else if (task.grantsImmunity) {
      winner.status = 'Safe';
      winner.isNominated = false;
    }
    await winner.save();
  }

  task.status = 'COMPLETED';
  task.winnerContestantCode = winner.contestantCode;
  task.winnerName = winner.name;
  task.completedAt = new Date();
  await task.save();

  await CustomerActivity.create({
    userId: req.user._id,
    type: 'boss-house',
    title: `Boss Task Won: ${winner.name}`,
    detail: `"${winner.name}" won "${task.title}" (+${task.pointsReward} performance pts)`,
    location: `Boss of House • Week ${task.weekNumber}`,
    icon: '🏆',
    badgeColor: 'amber',
    badgeText: task.grantsCaptaincy ? 'New Captain' : 'Task Winner'
  });

  const state = await emitBossSync();
  return sendSuccess(res, { message: 'Task completed and performance points awarded', data: { task, ...state } });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const param = req.params.id;
  const task = mongoose.Types.ObjectId.isValid(param)
    ? await BossTask.findByIdAndDelete(param)
    : await BossTask.findOneAndDelete({ taskCode: param });
  if (!task) throw new NotFoundError('Task not found');
  const state = await emitBossSync();
  return sendSuccess(res, { message: 'Task removed', data: state });
});

export const createBossVideo = asyncHandler(async (req, res) => {
  if (req.body.isLive) {
    await BossVideo.updateMany({ isLive: true }, { $set: { isLive: false } });
  }
  const video = await BossVideo.create({
    ...req.body,
    videoCode: `bvid_${Date.now()}`,
    createdBy: req.user._id
  });

  const state = await emitBossSync();
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BOSS_VIDEO_PUBLISHED',
    resourceType: 'BOSS_VIDEO',
    resourceId: video._id,
    req
  });

  return sendSuccess(res, { statusCode: 201, message: 'Boss video stream published', data: { video, ...state } });
});

export const trackBossVideoView = asyncHandler(async (req, res) => {
  const param = req.params.id;
  const query = mongoose.Types.ObjectId.isValid(param) ? { _id: param } : { videoCode: param };
  const video = await BossVideo.findOneAndUpdate(query, { $inc: { views: 1 } }, { new: true });
  if (!video) throw new NotFoundError('Boss video not found');
  return sendSuccess(res, { data: video });
});

export const deleteBossVideo = asyncHandler(async (req, res) => {
  const param = req.params.id;
  const video = mongoose.Types.ObjectId.isValid(param)
    ? await BossVideo.findByIdAndDelete(param)
    : await BossVideo.findOneAndDelete({ videoCode: param });
  if (!video) throw new NotFoundError('Boss video not found');
  const state = await emitBossSync();
  return sendSuccess(res, { message: 'Boss video removed', data: state });
});

export const eliminateContestant = asyncHandler(async (req, res) => {
  let target = null;
  if (req.body?.contestantId) {
    target = await findContestantByAnyId(req.body.contestantId);
  } else {
    const candidates = await BossContestant.find({
      status: { $in: ['Nominated', 'Danger Zone'] },
      isWinner: { $ne: true }
    }).lean();
    if (candidates.length === 0) {
      throw new BadRequestError('No nominated contestants available for elimination');
    }
    candidates.sort((a, b) => computeCombinedPerformance(a) - computeCombinedPerformance(b));
    target = await BossContestant.findById(candidates[0]._id);
  }

  if (!target) throw new NotFoundError('Contestant not found');
  if (target.status === 'Eliminated') {
    throw new BadRequestError(`${target.name} is already eliminated`);
  }

  target.status = 'Eliminated';
  target.isNominated = false;
  target.eliminatedWeek = req.body?.weekNumber || 1;
  target.eliminatedAt = new Date();
  await target.save();

  await CustomerActivity.create({
    userId: req.user._id,
    type: 'boss-house',
    title: `House Elimination (Week ${target.eliminatedWeek})`,
    detail: `${target.name} was eliminated based on votes (${target.votes}) & task score (${target.taskScore})`,
    location: 'Boss of House Elimination',
    icon: '🚪',
    badgeColor: 'red',
    badgeText: 'Eliminated'
  });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BOSS_CONTESTANT_ELIMINATED',
    resourceType: 'BOSS_CONTESTANT',
    resourceId: target._id,
    metadata: { name: target.name, votes: target.votes, taskScore: target.taskScore },
    req
  });

  const state = await emitBossSync();
  return sendSuccess(res, { message: `${target.name} eliminated from the house`, data: { eliminated: target, ...state } });
});

export const crownBossWinner = asyncHandler(async (req, res) => {
  let champion = null;
  if (req.body?.contestantId) {
    champion = await findContestantByAnyId(req.body.contestantId);
  } else {
    const finalists = await BossContestant.find({ status: { $ne: 'Eliminated' } }).lean();
    if (finalists.length === 0) {
      throw new BadRequestError('No active finalists available to crown');
    }
    finalists.sort((a, b) => computeCombinedPerformance(b) - computeCombinedPerformance(a));
    champion = await BossContestant.findById(finalists[0]._id);
  }

  if (!champion) throw new NotFoundError('Contestant not found');
  if (champion.status === 'Eliminated') {
    throw new BadRequestError('Cannot crown an eliminated contestant');
  }

  await BossContestant.updateMany(
    { _id: { $ne: champion._id }, isWinner: true },
    { $set: { isWinner: false, winnerTitle: '', status: 'Safe' } }
  );

  const titleText = req.body?.title?.trim() || 'Boss of House Champion 2026';
  champion.isWinner = true;
  champion.status = 'Winner';
  champion.isNominated = false;
  champion.winnerTitle = titleText;
  champion.crownedAt = new Date();
  await champion.save();

  await CustomerActivity.create({
    userId: req.user._id,
    type: 'boss-house',
    title: `🏆 Winner Crowned: ${champion.name}`,
    detail: `"${champion.name}" won the "${titleText}" title with ${champion.votes} votes & ${champion.taskScore} task pts!`,
    location: 'Boss of House Grand Finale',
    icon: '🏆',
    badgeColor: 'amber',
    badgeText: 'Title Winner'
  });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BOSS_WINNER_CROWNED',
    resourceType: 'BOSS_CONTESTANT',
    resourceId: champion._id,
    metadata: { name: champion.name, winnerTitle: titleText },
    req
  });

  const state = await emitBossSync();
  return sendSuccess(res, { message: `👑 ${champion.name} crowned ${titleText}!`, data: { winner: champion, ...state } });
});
