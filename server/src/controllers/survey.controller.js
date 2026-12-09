import { v4 as uuidv4 } from 'uuid';
import { Survey } from '../models/Survey.js';
import { SurveyResponse } from '../models/SurveyResponse.js';
import { Category } from '../models/Category.js';
import { Constituency } from '../models/Constituency.js';
import { QuestionTemplate } from '../models/QuestionTemplate.js';
import { env } from '../config/env.js';
import { ROLES, SURVEY_STATUS } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { buildSafeRegex, parsePagination } from '../utils/pagination.js';
import { BadRequestError, NotFoundError } from '../utils/ApiError.js';
import * as surveyService from '../services/survey.service.js';

export const listSurveys = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'publishedAt', 'title']);
  const isPrivileged = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SURVEY_CREATOR].includes(req.user.role);

  const andClauses = [];
  const filter = {};
  const now = new Date();
  if (!isPrivileged || req.query.publicOnly === 'true') {
    filter.visibility = 'PUBLIC';
    andClauses.push(
      {
        $or: [
          { status: SURVEY_STATUS.PUBLISHED },
          { status: SURVEY_STATUS.SCHEDULED, startDate: { $lte: now } }
        ]
      },
      { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $gte: now } }] }
    );
  } else if (req.query.status) {
    filter.status = req.query.status;
  } else if (req.query.activeState === 'active') {
    andClauses.push(
      {
        $or: [
          { status: SURVEY_STATUS.PUBLISHED },
          { status: SURVEY_STATUS.SCHEDULED, startDate: { $lte: now } }
        ]
      },
      { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $gte: now } }] }
    );
  } else if (req.query.activeState === 'inactive') {
    andClauses.push({
      $or: [
        { status: { $in: [SURVEY_STATUS.DRAFT, SURVEY_STATUS.PAUSED, SURVEY_STATUS.CLOSED, SURVEY_STATUS.ARCHIVED] } },
        { endDate: { $lt: now } }
      ]
    });
  }

  // Constituency & State Targeting Filter
  const constituencyKey = req.query.constituencyKey ? String(req.query.constituencyKey).toLowerCase().trim() : '';
  let stateFilter = req.query.state ? String(req.query.state).trim() : '';
  if (constituencyKey) {
    if (!stateFilter) {
      const cDoc = await Constituency.findOne({ constituencyKey }).select('state').lean();
      if (cDoc?.state) stateFilter = cDoc.state;
    }
    const targetOr = [
      { 'targetAudience.scope': { $exists: false } },
      { 'targetAudience.scope': 'ALL' },
      { 'targetAudience.scope': 'SELECTED_CONSTITUENCIES', 'targetAudience.constituencyKeys': constituencyKey }
    ];
    if (stateFilter) {
      targetOr.push({ 'targetAudience.scope': 'STATE', 'targetAudience.states': stateFilter });
    }
    andClauses.push({ $or: targetOr });
  } else if (stateFilter) {
    andClauses.push({
      $or: [
        { 'targetAudience.scope': { $exists: false } },
        { 'targetAudience.scope': 'ALL' },
        { 'targetAudience.scope': 'STATE', 'targetAudience.states': stateFilter }
      ]
    });
  }

  if (req.query.category) {
    const cat = await Category.findOne({ slug: String(req.query.category).toLowerCase() }).lean();
    if (cat) filter.categoryId = cat._id;
  } else if (req.query.categoryId) {
    filter.categoryId = req.query.categoryId;
  }

  if (req.query.featured === 'true') filter.featured = true;
  if (req.query.surveyType) filter.surveyType = req.query.surveyType;
  if (req.query.language && ['en', 'te'].includes(req.query.language)) filter.language = req.query.language;

  const searchRegex = buildSafeRegex(req.query.search);
  if (searchRegex) {
    andClauses.push({ $or: [{ title: searchRegex }, { description: searchRegex }, { tags: searchRegex }] });
  }

  if (andClauses.length > 0) {
    filter.$and = andClauses;
  }

  const [items, total] = await Promise.all([
    Survey.find(filter).populate('categoryId', 'name slug').sort(sort).skip(skip).limit(limit).lean(),
    Survey.countDocuments(filter)
  ]);

  const surveyIds = items.map((s) => s._id);
  const responseCounts = surveyIds.length
    ? await SurveyResponse.aggregate([
        { $match: { surveyId: { $in: surveyIds }, responseStatus: 'SUBMITTED' } },
        { $group: { _id: '$surveyId', count: { $sum: 1 } } }
      ])
    : [];
  const countMap = new Map(responseCounts.map((r) => [String(r._id), r.count]));
  const enriched = items.map((s) => ({
    ...s,
    totalResponses: countMap.get(String(s._id)) || 0,
    isCurrentlyOpen: surveyService.isSurveyCurrentlyOpen(s, now)
  }));

  return sendPaginated(res, { message: 'Surveys fetched', data: enriched, page, limit, total });
});

export const listFeaturedSurveys = asyncHandler(async (_req, res) => {
  const items = await Survey.find({
    status: SURVEY_STATUS.PUBLISHED,
    visibility: 'PUBLIC',
    featured: true
  })
    .sort({ publishedAt: -1 })
    .limit(10)
    .lean();
  return sendSuccess(res, { data: items });
});

export const listTrendingSurveys = asyncHandler(async (_req, res) => {
  const counts = await SurveyResponse.aggregate([
    { $match: { responseStatus: 'SUBMITTED' } },
    { $group: { _id: '$surveyId', responseCount: { $sum: 1 } } },
    { $sort: { responseCount: -1 } },
    { $limit: 10 }
  ]);
  const ids = counts.map((c) => c._id);
  const surveys = await Survey.find({
    _id: { $in: ids },
    status: SURVEY_STATUS.PUBLISHED,
    visibility: 'PUBLIC'
  }).lean();

  const countMap = new Map(counts.map((c) => [String(c._id), c.responseCount]));
  const result = surveys
    .map((s) => ({ ...s, responseCount: countMap.get(String(s._id)) || 0 }))
    .sort((a, b) => b.responseCount - a.responseCount);

  return sendSuccess(res, { data: result });
});

export const listUpcomingSurveys = asyncHandler(async (_req, res) => {
  const items = await Survey.find({
    status: SURVEY_STATUS.SCHEDULED,
    visibility: 'PUBLIC',
    startDate: { $gt: new Date() }
  })
    .sort({ startDate: 1 })
    .limit(10)
    .lean();
  return sendSuccess(res, { data: items });
});

export const getSurveyBySlug = asyncHandler(async (req, res) => {
  const survey = await Survey.findOne({ slug: req.params.slug }).populate('categoryId', 'name slug').lean();
  if (!survey) throw new NotFoundError('Survey not found');
  const isPrivileged = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SURVEY_CREATOR].includes(req.user.role);
  if (!isPrivileged && (survey.status !== SURVEY_STATUS.PUBLISHED || survey.visibility === 'PRIVATE')) {
    throw new NotFoundError('Survey not found');
  }
  return sendSuccess(res, { data: survey });
});

export const getSurvey = asyncHandler(async (req, res) => {
  const survey = await Survey.findById(req.params.id).populate('categoryId', 'name slug').lean();
  if (!survey) throw new NotFoundError('Survey not found');
  const isPrivileged = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SURVEY_CREATOR].includes(req.user.role);
  if (!isPrivileged && (survey.status !== SURVEY_STATUS.PUBLISHED || survey.visibility === 'PRIVATE')) {
    throw new NotFoundError('Survey not found');
  }
  return sendSuccess(res, { data: survey });
});

export const createSurvey = asyncHandler(async (req, res) => {
  const survey = await surveyService.createSurvey(req.body, req.user, req);
  return sendSuccess(res, { statusCode: 201, message: 'Survey created', data: survey });
});

export const updateSurvey = asyncHandler(async (req, res) => {
  const survey = await surveyService.updateSurvey(req.params.id, req.body, req.user, req);
  return sendSuccess(res, { message: 'Survey updated', data: survey });
});

export const deleteSurvey = asyncHandler(async (req, res) => {
  const result = await surveyService.deleteSurveySafe(req.params.id, req.user, req);
  return sendSuccess(res, { message: result.archived ? 'Survey archived' : 'Survey deleted', data: result });
});

export const addQuestion = asyncHandler(async (req, res) => {
  const survey = await Survey.findById(req.params.id);
  await surveyService.assertSurveyWriteAccess(survey, req.user);

  const nextOrder = survey.questions.length;
  const newQuestion = {
    ...req.body,
    questionId: req.body.questionId || `q_${nextOrder + 1}_${uuidv4().slice(0, 6)}`,
    displayOrder: req.body.displayOrder ?? nextOrder,
    options: (req.body.options || []).map((opt, idx) => ({
      ...opt,
      optionId: opt.optionId || `opt_${idx + 1}_${uuidv4().slice(0, 4)}`,
      displayOrder: opt.displayOrder ?? idx
    }))
  };

  survey.questions.push(newQuestion);
  await survey.save();
  return sendSuccess(res, { statusCode: 201, message: 'Question added', data: survey });
});

export const updateQuestion = asyncHandler(async (req, res) => {
  const survey = await Survey.findById(req.params.id);
  await surveyService.assertSurveyWriteAccess(survey, req.user);

  const q = survey.questions.find((item) => item.questionId === req.params.questionId);
  if (!q) throw new NotFoundError('Question not found');

  Object.assign(q, req.body);
  await survey.save();
  return sendSuccess(res, { message: 'Question updated', data: survey });
});

export const deleteQuestion = asyncHandler(async (req, res) => {
  const survey = await Survey.findById(req.params.id);
  await surveyService.assertSurveyWriteAccess(survey, req.user);

  const beforeLen = survey.questions.length;
  survey.questions = survey.questions.filter((item) => item.questionId !== req.params.questionId);
  if (survey.questions.length === beforeLen) throw new NotFoundError('Question not found');

  survey.questions.forEach((q, idx) => {
    q.displayOrder = idx;
  });
  await survey.save();
  return sendSuccess(res, { message: 'Question deleted', data: survey });
});

export const reorderQuestions = asyncHandler(async (req, res) => {
  const survey = await Survey.findById(req.params.id);
  await surveyService.assertSurveyWriteAccess(survey, req.user);

  const map = new Map(survey.questions.map((q) => [q.questionId, q]));
  const reordered = [];
  for (const qId of req.body.orderedQuestionIds) {
    const found = map.get(qId);
    if (!found) throw new BadRequestError(`Unknown question ID: ${qId}`);
    found.displayOrder = reordered.length;
    reordered.push(found);
  }
  if (reordered.length !== survey.questions.length) {
    throw new BadRequestError('orderedQuestionIds must include all survey questions');
  }
  survey.questions = reordered;
  await survey.save();
  return sendSuccess(res, { message: 'Questions reordered', data: survey });
});

export const publishSurvey = asyncHandler(async (req, res) => {
  const survey = await surveyService.transitionSurveyStatus(req.params.id, SURVEY_STATUS.PUBLISHED, req.user, req);
  return sendSuccess(res, { message: 'Survey published', data: survey });
});

export const scheduleSurvey = asyncHandler(async (req, res) => {
  const survey = await surveyService.transitionSurveyStatus(
    req.params.id,
    SURVEY_STATUS.SCHEDULED,
    req.user,
    req,
    req.body
  );
  return sendSuccess(res, { message: 'Survey scheduled', data: survey });
});

export const pauseSurvey = asyncHandler(async (req, res) => {
  const survey = await surveyService.transitionSurveyStatus(req.params.id, SURVEY_STATUS.PAUSED, req.user, req);
  return sendSuccess(res, { message: 'Survey paused', data: survey });
});

export const resumeSurvey = asyncHandler(async (req, res) => {
  const survey = await surveyService.transitionSurveyStatus(req.params.id, SURVEY_STATUS.PUBLISHED, req.user, req);
  return sendSuccess(res, { message: 'Survey resumed', data: survey });
});

export const closeSurvey = asyncHandler(async (req, res) => {
  const survey = await surveyService.transitionSurveyStatus(req.params.id, SURVEY_STATUS.CLOSED, req.user, req);
  return sendSuccess(res, { message: 'Survey closed', data: survey });
});

export const archiveSurvey = asyncHandler(async (req, res) => {
  const survey = await surveyService.transitionSurveyStatus(req.params.id, SURVEY_STATUS.ARCHIVED, req.user, req);
  return sendSuccess(res, { message: 'Survey archived', data: survey });
});

export const duplicateSurvey = asyncHandler(async (req, res) => {
  const copy = await surveyService.duplicateSurvey(req.params.id, req.user, req);
  return sendSuccess(res, { statusCode: 201, message: 'Survey duplicated', data: copy });
});

export const startSurvey = asyncHandler(async (req, res) => {
  const resp = await surveyService.startOrSubmitSurveyResponse({
    surveyId: req.params.id,
    body: req.body || {},
    req,
    submitFinal: false
  });
  return sendSuccess(res, { statusCode: 201, message: 'Survey session started', data: resp });
});

export const submitSurveyDirect = asyncHandler(async (req, res) => {
  const resp = await surveyService.startOrSubmitSurveyResponse({
    surveyId: req.params.id,
    body: req.body,
    req,
    submitFinal: req.body.submitImmediately !== false
  });
  return sendSuccess(res, { statusCode: 201, message: 'Survey response recorded', data: resp });
});

export const updateSurveyProgress = asyncHandler(async (req, res) => {
  const resp = await surveyService.startOrSubmitSurveyResponse({
    surveyId: req.params.id,
    body: req.body,
    req,
    submitFinal: false,
    existingResponseId: req.params.responseId
  });
  return sendSuccess(res, { message: 'Survey progress saved', data: resp });
});

export const finalizeSurveyResponse = asyncHandler(async (req, res) => {
  const resp = await surveyService.startOrSubmitSurveyResponse({
    surveyId: req.params.id,
    body: req.body || {},
    req,
    submitFinal: true,
    existingResponseId: req.params.responseId
  });
  return sendSuccess(res, { message: 'Survey response submitted', data: resp });
});

export const getSurveyResults = asyncHandler(async (req, res) => {
  const analytics = await surveyService.getSurveyAnalytics(req.params.id, req.user);
  return sendSuccess(res, { data: analytics });
});

export const getSurveyAnalytics = asyncHandler(async (req, res) => {
  const analytics = await surveyService.getSurveyAnalytics(req.params.id, req.user);
  return sendSuccess(res, { data: analytics });
});

export const listSurveyResponses = asyncHandler(async (req, res) => {
  const survey = await Survey.findById(req.params.id);
  await surveyService.assertSurveyWriteAccess(survey, req.user);

  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'submittedAt']);
  const filter = { surveyId: req.params.id };
  const [items, total] = await Promise.all([
    SurveyResponse.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    SurveyResponse.countDocuments(filter)
  ]);

  return sendPaginated(res, { data: items, page, limit, total });
});

export const exportSurveyResponses = asyncHandler(async (req, res) => {
  const survey = await Survey.findById(req.params.id);
  await surveyService.assertSurveyWriteAccess(survey, req.user);
  const csv = await surveyService.buildSurveyCsvExport(req.params.id);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="survey-${survey.slug}.csv"`);
  return res.status(200).send(csv);
});

export const saveSurveyDecision = asyncHandler(async (req, res) => {
  const survey = await Survey.findById(req.params.id);
  await surveyService.assertSurveyWriteAccess(survey, req.user);
  survey.decisionSummary = req.body.decisionSummary;
  survey.conclusionStatus = req.body.conclusionStatus || 'CONCLUDED';
  survey.concludedAt = new Date();
  await survey.save();
  return sendSuccess(res, { message: 'Executive decision saved', data: survey });
});

async function ensureStarterQuestionTemplates() {
  if (env.NODE_ENV === 'test') return;
  const count = await QuestionTemplate.estimatedDocumentCount();
  if (count > 0) return;
  await QuestionTemplate.insertMany([
    {
      questionText: 'Which political party / alliance do you trust most for your constituency development?',
      teluguText: 'మీ నియోజకవర్గ అభివృద్ధికి ఏ పార్టీపై మీకు అత్యధిక నమ్మకం ఉంది?',
      category: 'Party Preference',
      questionType: 'SINGLE_CHOICE',
      isPartyOptionQuestion: true,
      options: [
        { optionId: 'tpl_p1', text: 'TDP (కూటమి / Kutami)', symbol: '🚲', color: '#F5C754', displayOrder: 0 },
        { optionId: 'tpl_p2', text: 'YSRCP', symbol: '🌀', color: '#38BDF8', displayOrder: 1 },
        { optionId: 'tpl_p3', text: 'Congress (INC)', symbol: '✋', color: '#22C55E', displayOrder: 2 },
        { optionId: 'tpl_p4', text: 'BRS', symbol: '🚗', color: '#EC4899', displayOrder: 3 },
        { optionId: 'tpl_p5', text: 'BJP', symbol: '🪷', color: '#FB923C', displayOrder: 4 },
        { optionId: 'tpl_p6', text: 'JSP - JanaSena', symbol: '🥛', color: '#EF4444', displayOrder: 5 }
      ]
    },
    {
      questionText: 'What is the #1 urgent issue in your constituency that needs immediate government action?',
      teluguText: 'మీ నియోజకవర్గంలో తక్షణమే పరిష్కరించాల్సిన ప్రధాన సమస్య ఏమిటి?',
      category: 'Civic Priorities',
      questionType: 'SINGLE_CHOICE',
      options: [
        { optionId: 'tpl_c1', text: 'Roads, Drainage & Drinking Water', displayOrder: 0 },
        { optionId: 'tpl_c2', text: 'Youth Jobs & Skill Centers', displayOrder: 1 },
        { optionId: 'tpl_c3', text: 'Farmer Irrigation & MSP Support', displayOrder: 2 },
        { optionId: 'tpl_c4', text: 'Healthcare & Govt Schools', displayOrder: 3 }
      ]
    },
    {
      questionText: 'How do you rate the current MLA / local administration performance in your area?',
      teluguText: 'మీ ప్రాంతంలో ప్రస్తుత ప్రజాప్రతినిధి పనితీరును ఎలా రేట్ చేస్తారు?',
      category: 'Governance Rating',
      questionType: 'SINGLE_CHOICE',
      options: [
        { optionId: 'tpl_g1', text: 'Excellent / Very Satisfied', displayOrder: 0 },
        { optionId: 'tpl_g2', text: 'Good / Moderate Progress', displayOrder: 1 },
        { optionId: 'tpl_g3', text: 'Needs Major Improvement', displayOrder: 2 },
        { optionId: 'tpl_g4', text: 'Dissatisfied', displayOrder: 3 }
      ]
    }
  ]).catch(() => {});
}

export const listQuestionTemplates = asyncHandler(async (req, res) => {
  await ensureStarterQuestionTemplates();
  const filter = {};
  if (req.query.category && req.query.category !== 'All') {
    filter.category = req.query.category;
  }
  const templates = await QuestionTemplate.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  return sendSuccess(res, { message: 'Reusable question bank fetched', data: templates });
});

export const createQuestionTemplate = asyncHandler(async (req, res) => {
  const options = (req.body.options || []).map((opt, idx) => ({
    ...opt,
    optionId: opt.optionId || `tpl_opt_${idx + 1}_${uuidv4().slice(0, 4)}`,
    displayOrder: opt.displayOrder ?? idx
  }));
  const tpl = await QuestionTemplate.create({
    ...req.body,
    options,
    createdBy: req.user._id
  });
  return sendSuccess(res, { statusCode: 201, message: 'Question saved to reusable bank', data: tpl });
});

export const deleteQuestionTemplate = asyncHandler(async (req, res) => {
  const deleted = await QuestionTemplate.findByIdAndDelete(req.params.templateId);
  if (!deleted) throw new NotFoundError('Saved question template not found');
  return sendSuccess(res, { message: 'Saved question removed from bank' });
});
