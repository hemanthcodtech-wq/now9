import { z } from 'zod';
import mongoose from 'mongoose';
import { BossContestant } from '../models/BossContestant.js';
import { BossVote } from '../models/BossVote.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { deriveVoterKey } from '../utils/crypto.js';
import { ConflictError, NotFoundError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from '../services/audit.service.js';

export const createContestantSchema = {
  body: z.object({
    contestantCode: z.string().trim().optional(),
    name: z.string().trim().min(1).max(100),
    teluguName: z.string().trim().max(100).optional(),
    role: z.string().trim().max(100).optional(),
    status: z.enum(['Safe', 'Nominated', 'Danger Zone', 'Captain', 'Eliminated']).default('Nominated'),
    avatar: z.string().trim().max(20).default('🌟')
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

async function getFormattedContestants() {
  const list = await BossContestant.find().sort({ displayOrder: 1, createdAt: 1 }).lean();
  const totalVotes = list.reduce((sum, item) => sum + (item.votes || 0), 0);
  return list.map((item) => ({
    id: item.contestantCode || String(item._id),
    dbId: item._id,
    contestantCode: item.contestantCode,
    name: item.name,
    teluguName: item.teluguName,
    role: item.role,
    status: item.status,
    avatar: item.avatar,
    votes: item.votes || 0,
    percent: totalVotes > 0 ? Math.round(((item.votes || 0) / totalVotes) * 1000) / 10 : 0,
    isNominated: item.status === 'Nominated' || item.status === 'Danger Zone'
  }));
}

async function findContestantByAnyId(idOrCode) {
  if (mongoose.Types.ObjectId.isValid(idOrCode)) {
    const byId = await BossContestant.findById(idOrCode);
    if (byId) return byId;
  }
  return BossContestant.findOne({ contestantCode: idOrCode });
}

export const listContestants = asyncHandler(async (_req, res) => {
  const contestants = await getFormattedContestants();
  return sendSuccess(res, { message: 'Housemates fetched', data: { contestants } });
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
    votes: 0,
    isNominated
  });

  const contestants = await getFormattedContestants();
  emitSocketEvent('public', 'boss:updated', { contestants });
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BOSS_CONTESTANT_ADDED',
    resourceType: 'BOSS_CONTESTANT',
    resourceId: contestant._id,
    req
  });

  return sendSuccess(res, { statusCode: 201, message: 'Housemate added', data: { contestant, contestants } });
});

export const updateContestant = asyncHandler(async (req, res) => {
  const contestant = await findContestantByAnyId(req.params.id);
  if (!contestant) throw new NotFoundError('Housemate not found');

  Object.assign(contestant, req.body);
  contestant.isNominated = contestant.status === 'Nominated' || contestant.status === 'Danger Zone';
  await contestant.save();

  const contestants = await getFormattedContestants();
  emitSocketEvent('public', 'boss:updated', { contestants });
  return sendSuccess(res, { message: 'Housemate updated', data: { contestant, contestants } });
});

export const deleteContestant = asyncHandler(async (req, res) => {
  const contestant = await findContestantByAnyId(req.params.id);
  if (!contestant) throw new NotFoundError('Housemate not found');
  await contestant.deleteOne();
  await BossVote.deleteMany({ contestantId: contestant._id });

  const contestants = await getFormattedContestants();
  emitSocketEvent('public', 'boss:updated', { contestants });
  return sendSuccess(res, { message: 'Housemate deleted', data: { contestants } });
});

export const resetVotes = asyncHandler(async (req, res) => {
  await BossContestant.updateMany({}, { $set: { votes: 0 } });
  await BossVote.deleteMany({});
  const contestants = await getFormattedContestants();
  emitSocketEvent('public', 'boss:updated', { contestants });
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BOSS_VOTES_RESET',
    resourceType: 'BOSS_CONTESTANT',
    req
  });
  return sendSuccess(res, { message: 'Boss of House votes reset', data: { contestants } });
});

export const voteContestant = asyncHandler(async (req, res) => {
  const contestant = await findContestantByAnyId(req.body.contestantId);
  if (!contestant) throw new NotFoundError('Housemate not found');

  const voterKey = deriveVoterKey({
    userId: req.user?._id,
    anonymousIdentifier: req.body.anonymousIdentifier,
    req
  });
  const voteDay = new Date().toISOString().slice(0, 10);

  const alreadyVoted = await BossVote.exists({ voterKey, voteDay });
  if (alreadyVoted) {
    throw new ConflictError('You have already cast your Boss of House vote for today', 'DAILY_VOTE_LIMIT_REACHED');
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
      throw new ConflictError('You have already cast your Boss of House vote for today', 'DAILY_VOTE_LIMIT_REACHED');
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

  const contestants = await getFormattedContestants();
  emitSocketEvent('public', 'boss:updated', { contestants });
  emitSocketEvent('admin', 'boss:updated', { contestants });

  return sendSuccess(res, { statusCode: 201, message: 'Vote recorded', data: { contestants } });
});
