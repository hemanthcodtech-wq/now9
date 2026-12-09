import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';
import { Survey } from '../models/Survey.js';
import { SurveyVersion } from '../models/SurveyVersion.js';
import { SurveyResponse } from '../models/SurveyResponse.js';
import { SiteSetting } from '../models/SiteSetting.js';
import { ROLES, SURVEY_STATUS, SURVEY_STATUS_TRANSITIONS } from '../constants/roles.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '../utils/ApiError.js';
import { slugify } from '../utils/slug.js';
import { deriveVoterKey, escapeCsvCell } from '../utils/crypto.js';
import { emitSocketEvent } from '../sockets/index.js';
import { recordAuditLog } from './audit.service.js';

function normalizeQuestions(questions = []) {
  return questions.map((q, idx) => ({
    ...q,
    questionId: q.questionId || `q_${idx + 1}_${uuidv4().slice(0, 6)}`,
    displayOrder: q.displayOrder ?? idx,
    options: (q.options || []).map((opt, optIdx) => ({
      ...opt,
      optionId: opt.optionId || `opt_${optIdx + 1}_${uuidv4().slice(0, 4)}`,
      displayOrder: opt.displayOrder ?? optIdx
    }))
  }));
}

export function isSurveyCurrentlyOpen(survey, now = new Date()) {
  if (survey.status === SURVEY_STATUS.SCHEDULED && survey.startDate && now >= survey.startDate) {
    if (!survey.endDate || now <= survey.endDate) return true;
  }
  if (survey.status !== SURVEY_STATUS.PUBLISHED) return false;
  if (survey.startDate && now < survey.startDate) return false;
  if (survey.endDate && now > survey.endDate) return false;
  return true;
}

export function validateAnswersAgainstQuestions(questions, answers = [], requireAll = true) {
  const answerMap = new Map(answers.map((a) => [a.questionId, a]));
  const errors = [];

  for (const q of questions) {
    const ans = answerMap.get(q.questionId);
    const hasSelection = ans?.selectedOptionIds && ans.selectedOptionIds.length > 0;
    const hasText = ans?.textAnswer !== undefined && ans.textAnswer !== '';
    const hasNum = ans?.numericAnswer !== null && ans?.numericAnswer !== undefined;
    const hasRating = ans?.ratingAnswer !== null && ans?.ratingAnswer !== undefined;
    const hasRanking = ans?.rankingAnswer && ans.rankingAnswer.length > 0;
    const answered = hasSelection || hasText || hasNum || hasRating || hasRanking;

    if (requireAll && q.required && !answered) {
      errors.push({ field: q.questionId, message: `Answer required for: ${q.questionText}` });
      continue;
    }
    if (!ans || !answered) continue;

    if (['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'YES_NO', 'DROPDOWN', 'IMAGE_CHOICE'].includes(q.questionType)) {
      const validIds = new Set((q.options || []).map((o) => o.optionId));
      const selected = ans.selectedOptionIds || [];
      if (q.questionType !== 'MULTIPLE_CHOICE' && selected.length > 1) {
        errors.push({ field: q.questionId, message: 'Only one option may be selected' });
      }
      for (const optId of selected) {
        if (!validIds.has(optId)) {
          errors.push({ field: q.questionId, message: `Invalid option ID: ${optId}` });
        }
      }
      if (q.minimumSelections && selected.length < q.minimumSelections) {
        errors.push({ field: q.questionId, message: `Select at least ${q.minimumSelections} options` });
      }
      if (q.maximumSelections && selected.length > q.maximumSelections) {
        errors.push({ field: q.questionId, message: `Select at most ${q.maximumSelections} options` });
      }
    }

    if (['NUMBER', 'RATING', 'LIKERT'].includes(q.questionType)) {
      const val = q.questionType === 'NUMBER' ? ans.numericAnswer : ans.ratingAnswer ?? ans.numericAnswer;
      if (val !== null && val !== undefined) {
        if (q.minimumValue !== null && q.minimumValue !== undefined && val < q.minimumValue) {
          errors.push({ field: q.questionId, message: `Minimum allowed value is ${q.minimumValue}` });
        }
        if (q.maximumValue !== null && q.maximumValue !== undefined && val > q.maximumValue) {
          errors.push({ field: q.questionId, message: `Maximum allowed value is ${q.maximumValue}` });
        }
      }
    }
  }

  if (errors.length > 0) {
    throw new ValidationError('Survey response validation failed', errors);
  }
}

export async function createSurvey(payload, user, req) {
  const baseSlug = payload.slug ? slugify(payload.slug) : slugify(payload.title);
  const existing = await Survey.findOne({ slug: baseSlug });
  const slug = existing ? `${baseSlug}-${uuidv4().slice(0, 6)}` : baseSlug;

  const startDateVal = payload.startDate ? new Date(payload.startDate) : null;
  const endDateVal = payload.endDate ? new Date(payload.endDate) : null;

  const survey = await Survey.create({
    ...payload,
    startDate: startDateVal && !Number.isNaN(startDateVal.getTime()) ? startDateVal : null,
    endDate: endDateVal && !Number.isNaN(endDateVal.getTime()) ? endDateVal : null,
    slug,
    createdBy: user._id,
    questions: normalizeQuestions(payload.questions || []),
    status: SURVEY_STATUS.DRAFT,
    currentVersion: 1
  });

  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'SURVEY_CREATED',
    resourceType: 'SURVEY',
    resourceId: survey._id,
    req
  });

  return survey;
}

export async function assertSurveyWriteAccess(survey, user) {
  if (!survey) throw new NotFoundError('Survey not found');
  if (user.role === ROLES.SUPER_ADMIN || user.role === ROLES.ADMIN) return;
  if (user.role === ROLES.SURVEY_CREATOR && String(survey.createdBy) === String(user._id)) return;
  throw new ForbiddenError('Not authorized to modify this survey');
}

export async function updateSurvey(surveyId, payload, user, req) {
  const survey = await Survey.findById(surveyId);
  await assertSurveyWriteAccess(survey, user);

  const updates = { ...payload };
  delete updates.status;
  delete updates.createdBy;
  delete updates.currentVersion;

  if (updates.startDate !== undefined) {
    updates.startDate = updates.startDate ? new Date(updates.startDate) : null;
  }
  if (updates.endDate !== undefined) {
    updates.endDate = updates.endDate ? new Date(updates.endDate) : null;
  }
  if (updates.slug) updates.slug = slugify(updates.slug);
  if (updates.questions) {
    updates.questions = normalizeQuestions(updates.questions);
    if (survey.status === SURVEY_STATUS.PUBLISHED) {
      updates.currentVersion = survey.currentVersion + 1;
    }
  }

  Object.assign(survey, updates);
  await survey.save();

  if (survey.status === SURVEY_STATUS.PUBLISHED && updates.questions) {
    await SurveyVersion.create({
      surveyId: survey._id,
      version: survey.currentVersion,
      questionSnapshot: survey.questions,
      settingsSnapshot: {
        allowAnonymous: survey.allowAnonymous,
        allowMultipleResponses: survey.allowMultipleResponses,
        showResults: survey.showResults
      },
      createdBy: user._id,
      publishedAt: new Date()
    });
  }

  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'SURVEY_UPDATED',
    resourceType: 'SURVEY',
    resourceId: survey._id,
    req
  });

  return survey;
}

export async function transitionSurveyStatus(surveyId, nextStatus, user, req, extra = {}) {
  const survey = await Survey.findById(surveyId);
  await assertSurveyWriteAccess(survey, user);

  const allowed = SURVEY_STATUS_TRANSITIONS[survey.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new BadRequestError(`Cannot transition survey from ${survey.status} to ${nextStatus}`);
  }

  if (nextStatus === SURVEY_STATUS.PUBLISHED && (!survey.questions || survey.questions.length === 0)) {
    throw new BadRequestError('Cannot publish a survey with zero questions');
  }

  survey.status = nextStatus;
  if (extra.startDate) survey.startDate = new Date(extra.startDate);
  if (extra.endDate !== undefined) survey.endDate = extra.endDate ? new Date(extra.endDate) : null;

  if (nextStatus === SURVEY_STATUS.PUBLISHED) {
    survey.publishedAt = survey.publishedAt || new Date();
    const existingVer = await SurveyVersion.findOne({
      surveyId: survey._id,
      version: survey.currentVersion
    });
    if (!existingVer) {
      await SurveyVersion.create({
        surveyId: survey._id,
        version: survey.currentVersion,
        questionSnapshot: survey.questions,
        settingsSnapshot: {
          allowAnonymous: survey.allowAnonymous,
          allowMultipleResponses: survey.allowMultipleResponses,
          showResults: survey.showResults
        },
        createdBy: user._id,
        publishedAt: new Date()
      });
    } else {
      survey.currentVersion += 1;
      await SurveyVersion.create({
        surveyId: survey._id,
        version: survey.currentVersion,
        questionSnapshot: survey.questions,
        settingsSnapshot: {
          allowAnonymous: survey.allowAnonymous,
          allowMultipleResponses: survey.allowMultipleResponses,
          showResults: survey.showResults
        },
        createdBy: user._id,
        publishedAt: new Date()
      });
    }
  }

  await survey.save();
  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: `SURVEY_STATUS_${nextStatus}`,
    resourceType: 'SURVEY',
    resourceId: survey._id,
    req
  });

  return survey;
}

export async function deleteSurveySafe(surveyId, user, req) {
  const survey = await Survey.findById(surveyId);
  await assertSurveyWriteAccess(survey, user);

  const responseCount = await SurveyResponse.countDocuments({ surveyId: survey._id });
  if (responseCount > 0 || survey.status === SURVEY_STATUS.PUBLISHED) {
    // Controlled retention: archive instead of hard-deleting historical responses
    survey.status = SURVEY_STATUS.ARCHIVED;
    await survey.save();
    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      action: 'SURVEY_ARCHIVED_ON_DELETE',
      resourceType: 'SURVEY',
      resourceId: survey._id,
      req
    });
    return { archived: true, survey };
  }

  await survey.deleteOne();
  await SurveyVersion.deleteMany({ surveyId: survey._id });
  return { deleted: true };
}

export async function duplicateSurvey(surveyId, user, req) {
  const original = await Survey.findById(surveyId).lean();
  await assertSurveyWriteAccess(original, user);

  const copyTitle = `${original.title} (Copy)`;
  const copy = await Survey.create({
    title: copyTitle,
    slug: `${slugify(original.title)}-${uuidv4().slice(0, 6)}`,
    description: original.description,
    shortDescription: original.shortDescription,
    coverImage: original.coverImage,
    categoryId: original.categoryId,
    createdBy: user._id,
    surveyType: original.surveyType,
    questions: normalizeQuestions(original.questions),
    tags: original.tags,
    visibility: original.visibility,
    allowAnonymous: original.allowAnonymous,
    allowMultipleResponses: original.allowMultipleResponses,
    allowPartialResponses: original.allowPartialResponses,
    showResults: original.showResults,
    estimatedTime: original.estimatedTime,
    status: SURVEY_STATUS.DRAFT,
    currentVersion: 1
  });

  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'SURVEY_DUPLICATED',
    resourceType: 'SURVEY',
    resourceId: copy._id,
    req
  });

  return copy;
}

export async function startOrSubmitSurveyResponse({ surveyId, body, req, submitFinal = false, existingResponseId = null }) {
  const survey = await Survey.findById(surveyId);
  if (!survey) throw new NotFoundError('Survey not found');
  if (!isSurveyCurrentlyOpen(survey)) {
    throw new BadRequestError('This survey is not currently accepting responses', [], 'SURVEY_CLOSED');
  }
  if (
    survey.targetAudience?.scope === 'SELECTED_CONSTITUENCIES' &&
    Array.isArray(survey.targetAudience.constituencyKeys) &&
    survey.targetAudience.constituencyKeys.length > 0 &&
    body.constituencyKey &&
    !survey.targetAudience.constituencyKeys.includes(String(body.constituencyKey).toLowerCase())
  ) {
    throw new ForbiddenError('This survey is restricted to selected constituencies only', 'CONSTITUENCY_NOT_TARGETED');
  }
  if (!survey.allowAnonymous && !req.user) {
    throw new ForbiddenError('Authentication is required to participate in this survey');
  }

  const voterKey = deriveVoterKey({
    userId: req.user?._id,
    anonymousIdentifier: body.anonymousIdentifier,
    req
  });

  if (body.idempotencyKey) {
    const idempotentMatch = await SurveyResponse.findOne({
      surveyId: survey._id,
      idempotencyKey: body.idempotencyKey
    });
    if (idempotentMatch) {
      return idempotentMatch;
    }
  }

  if (!survey.allowMultipleResponses && !existingResponseId) {
    const alreadySubmitted = await SurveyResponse.findOne({
      surveyId: survey._id,
      voterKey,
      responseStatus: 'SUBMITTED'
    });
    if (alreadySubmitted) {
      throw new ConflictError('You have already submitted a response to this survey', 'DUPLICATE_RESPONSE');
    }
  }

  const versionDoc = await SurveyVersion.findOne({
    surveyId: survey._id,
    version: survey.currentVersion
  }).lean();
  const questions = versionDoc?.questionSnapshot || survey.questions;

  const isFinal = Boolean(submitFinal || body.submitImmediately);
  validateAnswersAgainstQuestions(questions, body.answers || [], isFinal);

  if (existingResponseId) {
    const resp = await SurveyResponse.findOne({ _id: existingResponseId, surveyId: survey._id });
    if (!resp) throw new NotFoundError('Survey response session not found');
    if (resp.voterKey !== voterKey) throw new ForbiddenError('Not authorized to modify this response');
    if (resp.responseStatus === 'SUBMITTED') {
      throw new ConflictError('Finalized survey responses cannot be modified', 'RESPONSE_LOCKED');
    }

    resp.answers = body.answers || resp.answers;
    if (body.selectedParty) resp.selectedParty = body.selectedParty;
    if (body.constituencyKey) resp.constituencyKey = body.constituencyKey;
    if (body.location) resp.location = body.location;

    if (isFinal) {
      resp.responseStatus = 'SUBMITTED';
      resp.submittedAt = new Date();
      resp.completionDuration = Math.max(1, Math.round((resp.submittedAt - resp.startedAt) / 1000));
    }
    await resp.save();

    if (isFinal) {
      emitSocketEvent(`survey:${survey._id}`, 'survey:response', { surveyId: String(survey._id) });
      emitSocketEvent('admin', 'survey:response', { surveyId: String(survey._id) });
    }
    return resp;
  }

  const now = new Date();
  const responseDoc = await SurveyResponse.create({
    surveyId: survey._id,
    surveyVersion: survey.currentVersion,
    respondentId: req.user?._id || null,
    anonymousIdentifier: body.anonymousIdentifier || '',
    voterKey,
    idempotencyKey: body.idempotencyKey || undefined,
    selectedParty: body.selectedParty || {},
    constituencyKey: body.constituencyKey || '',
    location: body.location || {},
    answers: body.answers || [],
    responseStatus: isFinal ? 'SUBMITTED' : 'IN_PROGRESS',
    startedAt: now,
    submittedAt: isFinal ? now : null,
    completionDuration: isFinal ? 1 : 0,
    consentReference: body.consentReference || ''
  });

  if (isFinal) {
    emitSocketEvent(`survey:${survey._id}`, 'survey:response', { surveyId: String(survey._id) });
    emitSocketEvent('admin', 'survey:response', { surveyId: String(survey._id) });
  }

  return responseDoc;
}

export async function getSurveyAnalytics(surveyId, user) {
  const survey = await Survey.findById(surveyId).lean();
  if (!survey) throw new NotFoundError('Survey not found');

  const isPrivileged =
    user &&
    (user.role === ROLES.SUPER_ADMIN ||
      user.role === ROLES.ADMIN ||
      (user.role === ROLES.SURVEY_CREATOR && String(survey.createdBy) === String(user._id)));

  if (!isPrivileged) {
    const siteSetting = await SiteSetting.findOne({ key: 'default' }).lean();
    if (siteSetting?.resultsEmbargoActive || !survey.showResults) {
      throw new ForbiddenError('Survey results are embargoed and visible to authorized analysts only', 'RESULTS_EMBARGOED');
    }
  }

  const [statusStats, optionStats, timeline, constituencyStats, partyStats] = await Promise.all([
    SurveyResponse.aggregate([
      { $match: { surveyId: new mongoose.Types.ObjectId(surveyId) } },
      {
        $group: {
          _id: '$responseStatus',
          count: { $sum: 1 },
          avgDuration: { $avg: '$completionDuration' }
        }
      }
    ]),
    SurveyResponse.aggregate([
      { $match: { surveyId: new mongoose.Types.ObjectId(surveyId), responseStatus: 'SUBMITTED' } },
      { $unwind: '$answers' },
      { $unwind: { path: '$answers.selectedOptionIds', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { questionId: '$answers.questionId', optionId: '$answers.selectedOptionIds' },
          count: { $sum: 1 },
          avgRating: { $avg: '$answers.ratingAnswer' },
          avgNumeric: { $avg: '$answers.numericAnswer' }
        }
      }
    ]),
    SurveyResponse.aggregate([
      { $match: { surveyId: new mongoose.Types.ObjectId(surveyId), responseStatus: 'SUBMITTED' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$submittedAt' } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]),
    SurveyResponse.aggregate([
      { $match: { surveyId: new mongoose.Types.ObjectId(surveyId), responseStatus: 'SUBMITTED' } },
      { $group: { _id: '$constituencyKey', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 30 }
    ]),
    SurveyResponse.aggregate([
      { $match: { surveyId: new mongoose.Types.ObjectId(surveyId), responseStatus: 'SUBMITTED' } },
      { $group: { _id: '$selectedParty.name', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ])
  ]);

  const completed = statusStats.find((s) => s._id === 'SUBMITTED')?.count || 0;
  const incomplete = statusStats.find((s) => s._id === 'IN_PROGRESS')?.count || 0;
  const totalResponses = completed + incomplete;
  const avgDuration = Math.round(statusStats.find((s) => s._id === 'SUBMITTED')?.avgDuration || 0);

  const optionCountMap = new Map();
  const questionExtrasMap = new Map();
  for (const row of optionStats) {
    if (row._id.optionId) {
      optionCountMap.set(`${row._id.questionId}:${row._id.optionId}`, row.count);
    }
    if (row.avgRating !== null || row.avgNumeric !== null) {
      questionExtrasMap.set(row._id.questionId, {
        avgRating: row.avgRating ? Math.round(row.avgRating * 100) / 100 : null,
        avgNumeric: row.avgNumeric ? Math.round(row.avgNumeric * 100) / 100 : null
      });
    }
  }

  const questionAnalytics = (survey.questions || []).map((q) => {
    const optionBreakdown = (q.options || []).map((opt) => {
      const count = optionCountMap.get(`${q.questionId}:${opt.optionId}`) || 0;
      const percent = completed > 0 ? Math.round((count / completed) * 1000) / 10 : 0;
      return {
        optionId: opt.optionId,
        text: opt.text,
        count,
        percent
      };
    });
    return {
      questionId: q.questionId,
      questionText: q.questionText,
      questionType: q.questionType,
      options: optionBreakdown,
      ...(questionExtrasMap.get(q.questionId) || {})
    };
  });

  return {
    surveyId: survey._id,
    title: survey.title,
    surveyType: survey.surveyType,
    status: survey.status,
    startDate: survey.startDate,
    endDate: survey.endDate,
    targetAudience: survey.targetAudience || {},
    decisionSummary: survey.decisionSummary || '',
    conclusionStatus: survey.conclusionStatus || 'PENDING',
    concludedAt: survey.concludedAt || null,
    totalResponses,
    completedResponses: completed,
    incompleteResponses: incomplete,
    completionRate: totalResponses > 0 ? Math.round((completed / totalResponses) * 1000) / 10 : 0,
    averageCompletionDurationSeconds: avgDuration,
    questionAnalytics,
    constituencyBreakdown: constituencyStats
      .filter((c) => c._id)
      .map((c) => ({
        constituencyKey: c._id,
        count: c.count,
        percent: completed > 0 ? Math.round((c.count / completed) * 1000) / 10 : 0
      })),
    partyBreakdown: partyStats
      .filter((p) => p._id)
      .map((p) => ({
        partyName: p._id,
        count: p.count,
        percent: completed > 0 ? Math.round((p.count / completed) * 1000) / 10 : 0
      })),
    dailyTrend: timeline.map((t) => ({ date: t._id, count: t.count }))
  };
}

export async function buildSurveyCsvExport(surveyId) {
  const survey = await Survey.findById(surveyId).lean();
  if (!survey) throw new NotFoundError('Survey not found');
  const responses = await SurveyResponse.find({ surveyId, responseStatus: 'SUBMITTED' })
    .sort({ submittedAt: -1 })
    .lean();

  const headers = ['ResponseID', 'SubmittedAt', 'Constituency', 'SelectedParty', 'DurationSec', 'AnswersJSON'];
  const rows = responses.map((r) => [
    escapeCsvCell(r._id),
    escapeCsvCell(r.submittedAt ? new Date(r.submittedAt).toISOString() : ''),
    escapeCsvCell(r.constituencyKey || ''),
    escapeCsvCell(r.selectedParty?.name || ''),
    escapeCsvCell(r.completionDuration || 0),
    escapeCsvCell(JSON.stringify(r.answers || []))
  ]);

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}
