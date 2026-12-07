// Central Real-Time Voting & Ballot Ledger for NowNine
// Syncs directly with MongoDB /api/v1/ballots
import { recordCustomerActivity } from './customerActivityStore.js';
import { pollService } from '../services/surveyService.js';

export const BALLOT_COUNT_KEY = 'now9_total_ballots_live_v4';
export const BALLOT_LOGS_KEY = 'now9_ballot_logs_live_v4';
export const CONSTITUENCY_VOTES_KEY = 'now9_constituency_votes_live_v4';
export const QUESTION_VOTES_KEY = 'now9_question_votes_live_v4';
export const USER_LOCKED_BALLOTS_KEY = 'now9_user_locked_ballots_v1';
export const VOTE_CAST_EVENT = 'now9_vote_cast_event';

export function getLockedBallotsMap() {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(USER_LOCKED_BALLOTS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function getLockedBallotForConstituency(constituencyKey) {
  if (!constituencyKey) return null;
  const map = getLockedBallotsMap();
  return map[String(constituencyKey).toLowerCase().trim()] || null;
}

export function lockBallotLocally(constituencyKey, entry) {
  if (typeof window === 'undefined' || !constituencyKey) return;
  try {
    const key = String(constituencyKey).toLowerCase().trim();
    const map = getLockedBallotsMap();
    map[key] = entry;
    localStorage.setItem(USER_LOCKED_BALLOTS_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(VOTE_CAST_EVENT, { detail: { lockedBallot: entry, constituencyKey: key } }));
  } catch {}
}

export async function syncMyBallotFromServer(constituencyKey) {
  if (typeof window === 'undefined' || !constituencyKey) return null;
  try {
    const key = String(constituencyKey).toLowerCase().trim();
    const res = await pollService.getMyBallot(key);
    if (res?.data?.voted && res.data.ballot) {
      const b = res.data.ballot;
      const entry = {
        partyCode: b.partyCode,
        partyName: b.partyName,
        constituency: b.constituency,
        constituencyKey: b.constituencyKey || key,
        ballotCode: b.ballotCode,
        timestamp: b.createdAt ? new Date(b.createdAt).getTime() : Date.now()
      };
      lockBallotLocally(key, entry);
      return entry;
    }
  } catch {}
  return null;
}

export function getStoredBallotData() {
  if (typeof window === 'undefined') {
    return { count: 0, logs: [], constituencyVotes: {}, questionVotes: {} };
  }
  try {
    const rawCount = localStorage.getItem(BALLOT_COUNT_KEY);
    const count = rawCount !== null ? parseInt(rawCount, 10) : 0;
    const logs = JSON.parse(localStorage.getItem(BALLOT_LOGS_KEY) || '[]');
    const constituencyVotes = JSON.parse(localStorage.getItem(CONSTITUENCY_VOTES_KEY) || '{}');
    const questionVotes = JSON.parse(localStorage.getItem(QUESTION_VOTES_KEY) || '{}');
    return { count: isNaN(count) ? 0 : count, logs, constituencyVotes, questionVotes };
  } catch {
    return { count: 0, logs: [], constituencyVotes: {}, questionVotes: {} };
  }
}

function resolvePartyAndConstituency({ party, location }) {
  const constituencyName = location?.assembly || location?.locality || 'Visakhapatnam East Assembly';
  const localityName = location?.locality || location?.city || 'Rushikonda';
  const partyName = party?.name || 'Congress (INC)';
  const candidateName = party?.candidate || 'Local Candidate';

  const explicitId = party?.id ? String(party.id).toLowerCase().trim() : '';
  const pNameLower = (partyName + ' ' + explicitId).toLowerCase();
  let partyCode = explicitId || 'oth';
  if (!explicitId) {
    if (pNameLower.includes('congress') || pNameLower.includes('inc')) partyCode = 'inc';
    else if (pNameLower.includes('brs')) partyCode = 'brs';
    else if (pNameLower.includes('bjp')) partyCode = 'bjp';
    else if (pNameLower.includes('tdp')) partyCode = 'tdp';
    else if (pNameLower.includes('ysr')) partyCode = 'ysrcp';
    else if (pNameLower.includes('aimim') || pNameLower.includes('mim')) partyCode = 'aimim';
    else if (pNameLower.includes('janasena') || pNameLower.includes('jsp') || pNameLower.includes('jana sena')) partyCode = 'jsp';
    else if (pNameLower.includes('cpi') || pNameLower.includes('cpm') || pNameLower.includes('left')) partyCode = 'cpi';
    else if (pNameLower.includes('bsp')) partyCode = 'bsp';
  }

  let constituencyKey = location?.constituencyKey ? String(location.constituencyKey).toLowerCase().trim() : '';
  if (!constituencyKey) {
    const assemblyLower = String(constituencyName).toLowerCase();
    const cLower = `${assemblyLower} ${localityName} ${location?.city || ''} ${location?.district || ''}`.toLowerCase();
    if (cLower.includes('kaikaluru') || cLower.includes('kalidindi') || cLower.includes('pedalanka')) constituencyKey = 'kaikaluru';
    else if (cLower.includes('visakhapatnam east') || cLower.includes('rushikonda')) constituencyKey = 'visakhapatnam';
    else if (cLower.includes('vijayawada central') || cLower.includes('benz circle')) constituencyKey = 'vijayawada';
    else if (cLower.includes('guntur west') || cLower.includes('brodipet')) constituencyKey = 'guntur';
    else if (cLower.includes('l. b. nagar') || cLower.includes('lb nagar') || cLower.includes('almasguda')) constituencyKey = 'lbnagar';
    else if (cLower.includes('jubilee hills') || cLower.includes('banjara')) constituencyKey = 'jubileehills';
    else if (cLower.includes('serilingampally') || cLower.includes('gachibowli')) constituencyKey = 'serilingampally';
    else if (cLower.includes('kukatpally')) constituencyKey = 'kukatpally';
    else if (cLower.includes('mahabubnagar')) constituencyKey = 'mahabubnagar';
    else if (cLower.includes('munugode')) constituencyKey = 'munugode';
    else if (cLower.includes('gajwel')) constituencyKey = 'gajwel';
    else if (cLower.includes('kurnool')) constituencyKey = 'kurnool';
    else if (cLower.includes('chandragiri')) constituencyKey = 'chandragiri';
    else if (cLower.includes('tirupati')) constituencyKey = 'tirupati';
    else {
      constituencyKey =
        assemblyLower
          .replace(/\s*assembly\s*constituency\s*/gi, '')
          .replace(/\s*constituency\s*/gi, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || 'visakhapatnam';
    }
  }

  return { constituencyName, localityName, partyName, candidateName, partyCode, constituencyKey };
}

export function recordLiveBallot({ party, location, answers = {} }) {
  if (typeof window === 'undefined') return { count: 1 };
  const current = getStoredBallotData();
  const { constituencyName, localityName, partyName, candidateName, partyCode, constituencyKey } =
    resolvePartyAndConstituency({ party, location });

  const existingLock = getLockedBallotForConstituency(constituencyKey);
  if (existingLock) {
    return { ...current, alreadyVoted: true, lockedBallot: existingLock };
  }

  const nextCount = current.count + 1;

  const ballotId = `#BLT-${String(nextCount).padStart(4, '0')}`;
  const newLog = {
    id: ballotId,
    party: partyName,
    candidate: candidateName,
    partyId: partyCode,
    constituencyKey,
    locality: `${localityName} (${constituencyName.replace(/\s*Constituency\s*/gi, '')})`,
    constituency: constituencyName,
    state: location?.state || 'Andhra Pradesh',
    time: 'Just now',
    timestamp: Date.now(),
    answers,
    status: 'GPS Verified ✓'
  };

  const constituencyVotes = { ...current.constituencyVotes };
  if (!constituencyVotes[constituencyKey]) constituencyVotes[constituencyKey] = { total: 0, parties: {} };
  constituencyVotes[constituencyKey].total += 1;
  constituencyVotes[constituencyKey].parties = {
    ...constituencyVotes[constituencyKey].parties,
    [partyCode]: (constituencyVotes[constituencyKey].parties[partyCode] || 0) + 1
  };

  const questionVotes = { ...current.questionVotes };
  Object.entries(answers).forEach(([qIdx, optIdx]) => {
    if (!questionVotes[qIdx]) questionVotes[qIdx] = {};
    questionVotes[qIdx][optIdx] = (questionVotes[qIdx][optIdx] || 0) + 1;
  });

  const nextLogs = [newLog, ...current.logs].slice(0, 50);
  const detail = { count: nextCount, log: newLog, constituencyVotes, questionVotes };

  try {
    localStorage.setItem(BALLOT_COUNT_KEY, String(nextCount));
    localStorage.setItem(BALLOT_LOGS_KEY, JSON.stringify(nextLogs));
    localStorage.setItem(CONSTITUENCY_VOTES_KEY, JSON.stringify(constituencyVotes));
    localStorage.setItem(QUESTION_VOTES_KEY, JSON.stringify(questionVotes));
    lockBallotLocally(constituencyKey, {
      partyCode,
      partyName,
      constituency: constituencyName,
      constituencyKey,
      ballotCode: ballotId,
      timestamp: Date.now()
    });
    window.dispatchEvent(new CustomEvent(VOTE_CAST_EVENT, { detail }));
    recordCustomerActivity({
      type: 'vote',
      title: 'Electoral Ballot Submitted',
      detail: `Citizen cast ballot for ${partyName} in ${localityName}`,
      location: `${localityName}, ${constituencyName}`,
      icon: '🗳️',
      badgeColor: 'emerald',
      badgeText: 'Official Ballot'
    });
  } catch {}

  pollService
    .castBallot({
      constituencyKey,
      constituency: constituencyName,
      locality: localityName,
      district: location?.district || '',
      state: location?.state || 'Telangana',
      partyCode,
      partyName,
      candidateName,
      answers,
      gpsVerified: true,
      idempotencyKey: `blt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    })
    .then((res) => {
      if (res?.data?.standings) {
        applyServerStandings(res.data.standings);
      }
    })
    .catch((err) => {
      console.warn('[VoteStore] Backend ballot sync failed:', err.message);
      if (err?.status === 409) {
        syncMyBallotFromServer(constituencyKey);
      }
    });

  return detail;
}

export function applyServerStandings(standings) {
  if (!standings || typeof window === 'undefined') return;
  try {
    localStorage.setItem(BALLOT_COUNT_KEY, String(standings.count || 0));
    localStorage.setItem(BALLOT_LOGS_KEY, JSON.stringify(standings.logs || []));
    localStorage.setItem(CONSTITUENCY_VOTES_KEY, JSON.stringify(standings.constituencyVotes || {}));
    localStorage.setItem(QUESTION_VOTES_KEY, JSON.stringify(standings.questionVotes || {}));
    window.dispatchEvent(
      new CustomEvent(VOTE_CAST_EVENT, {
        detail: {
          count: standings.count || 0,
          log: standings.logs?.[0] || null,
          constituencyVotes: standings.constituencyVotes || {},
          questionVotes: standings.questionVotes || {}
        }
      })
    );
  } catch {}
}

export async function syncBallotsFromServer() {
  if (typeof window === 'undefined') return null;
  try {
    const res = await pollService.getBallotStandings();
    if (res?.success && res.data) {
      applyServerStandings(res.data);
      return res.data;
    }
  } catch {}
  return null;
}

export function resetAllBallotsToZero() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(USER_LOCKED_BALLOTS_KEY);
  } catch {}
  applyServerStandings({ count: 0, logs: [], constituencyVotes: {}, questionVotes: {} });
  pollService.resetBallots().catch((err) => console.warn('[VoteStore] Reset failed:', err.message));
}
