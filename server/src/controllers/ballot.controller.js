import { z } from 'zod';
import { Ballot } from '../models/Ballot.js';
import { CustomerActivity } from '../models/CustomerActivity.js';
import { SiteSetting } from '../models/SiteSetting.js';
import { ROLES } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { deriveVoterKey, sha256 } from '../utils/crypto.js';
import { ForbiddenError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from '../services/audit.service.js';

export const createBallotSchema = {
  body: z.object({
    constituencyKey: z.string().trim().min(1),
    constituency: z.string().trim().optional(),
    locality: z.string().trim().optional(),
    district: z.string().trim().optional(),
    state: z.string().trim().optional(),
    partyCode: z.string().trim().min(1),
    partyName: z.string().trim().min(1),
    candidateName: z.string().trim().optional(),
    answers: z.record(z.number().int().min(0).max(20)).optional(),
    gpsVerified: z.boolean().optional(),
    anonymousIdentifier: z.string().optional(),
    idempotencyKey: z.string().optional()
  })
};

export const castBallot = asyncHandler(async (req, res) => {
  const body = req.body;
  if (body.idempotencyKey) {
    const existing = await Ballot.findOne({ idempotencyKey: body.idempotencyKey }).lean();
    if (existing) {
      return sendSuccess(res, { message: 'Ballot already recorded', data: existing });
    }
  }

  const voterKey = deriveVoterKey({
    userId: req.user?._id,
    anonymousIdentifier: body.anonymousIdentifier,
    req
  });

  const totalCount = await Ballot.countDocuments();
  const ballotCode = `#BLT-${String(totalCount + 1).padStart(4, '0')}`;
  const auditHash = `SHA256:${sha256(`${ballotCode}:${body.constituencyKey}:${body.partyCode}:${Date.now()}`).slice(0, 16)}`;

  const ballot = await Ballot.create({
    ballotCode,
    userId: req.user?._id || null,
    voterKey,
    constituencyKey: body.constituencyKey.toLowerCase(),
    constituency: body.constituency || body.constituencyKey,
    locality: body.locality || '',
    district: body.district || '',
    state: body.state || 'Telangana',
    partyCode: body.partyCode.toLowerCase(),
    partyName: body.partyName,
    candidateName: body.candidateName || '',
    answers: body.answers || {},
    gpsVerified: body.gpsVerified !== false,
    auditHash,
    idempotencyKey: body.idempotencyKey || undefined
  });

  await CustomerActivity.create({
    userId: req.user?._id || null,
    type: 'vote',
    title: 'Electoral Ballot Submitted',
    detail: `Citizen cast ballot for ${ballot.partyName} in ${ballot.locality || ballot.constituency}`,
    location: `${ballot.locality || ballot.constituency}, ${ballot.state}`,
    icon: '🗳️',
    badgeColor: 'emerald',
    badgeText: 'Official Ballot',
    metadata: { ballotCode, party: ballot.partyName, constituencyKey: ballot.constituencyKey }
  });

  const standings = await aggregateBallotStandings();
  emitSocketEvent('admin', 'ballot:cast', { ballot, standings });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Ballot recorded successfully',
    data: { ballot, standings }
  });
});

export async function aggregateBallotStandings() {
  const [totalCount, constituencyAgg, recentLogs, allBallots] = await Promise.all([
    Ballot.countDocuments(),
    Ballot.aggregate([
      {
        $group: {
          _id: { constituencyKey: '$constituencyKey', partyCode: '$partyCode' },
          votes: { $sum: 1 }
        }
      }
    ]),
    Ballot.find().sort({ createdAt: -1 }).limit(50).lean(),
    Ballot.find({}, { answers: 1 }).lean()
  ]);

  const constituencyVotes = {};
  for (const row of constituencyAgg) {
    const key = row._id.constituencyKey;
    const party = row._id.partyCode;
    if (!constituencyVotes[key]) {
      constituencyVotes[key] = { total: 0, parties: {} };
    }
    constituencyVotes[key].total += row.votes;
    constituencyVotes[key].parties[party] = (constituencyVotes[key].parties[party] || 0) + row.votes;
  }

  const questionVotes = {};
  for (const b of allBallots) {
    const ansEntries = b.answers instanceof Map ? b.answers.entries() : Object.entries(b.answers || {});
    for (const [qIdx, optIdx] of ansEntries) {
      if (!questionVotes[qIdx]) questionVotes[qIdx] = {};
      questionVotes[qIdx][optIdx] = (questionVotes[qIdx][optIdx] || 0) + 1;
    }
  }

  return {
    count: totalCount,
    constituencyVotes,
    questionVotes,
    logs: recentLogs.map((l) => ({
      id: l.ballotCode,
      dbId: l._id,
      party: l.partyName,
      candidate: l.candidateName,
      partyId: l.partyCode,
      constituencyKey: l.constituencyKey,
      locality: l.locality ? `${l.locality} (${l.constituency})` : l.constituency,
      constituency: l.constituency,
      state: l.state,
      timestamp: new Date(l.createdAt).getTime(),
      time: new Date(l.createdAt).toLocaleTimeString(),
      status: l.gpsVerified ? 'GPS Verified ✓' : 'Recorded ✓',
      hash: l.auditHash
    }))
  };
}

export const getBallotStandings = asyncHandler(async (req, res) => {
  const isPrivileged = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role);
  if (!isPrivileged) {
    const settings = await SiteSetting.findOne({ key: 'default' }).lean();
    if (settings?.resultsEmbargoActive !== false) {
      throw new ForbiddenError('Ballot standings are restricted under Results Embargo', 'RESULTS_EMBARGOED');
    }
  }

  const standings = await aggregateBallotStandings();
  return sendSuccess(res, { message: 'Ballot standings fetched', data: standings });
});

export const resetBallots = asyncHandler(async (req, res) => {
  await Ballot.deleteMany({});
  await recordAuditLog({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'BALLOTS_RESET',
    resourceType: 'BALLOT',
    req
  });
  emitSocketEvent('admin', 'ballot:reset', { count: 0 });
  return sendSuccess(res, { message: 'All ballots reset to zero', data: { count: 0 } });
});
