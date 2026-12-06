import { v4 as uuidv4 } from 'uuid';
import { Survey } from '../models/Survey.js';
import { SurveyResponse } from '../models/SurveyResponse.js';
import { Category } from '../models/Category.js';
import { ROLES, SURVEY_STATUS } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { buildSafeRegex, parsePagination } from '../utils/pagination.js';
import { BadRequestError, NotFoundError } from '../utils/ApiError.js';
import * as surveyService from '../services/survey.service.js';

export const listSurveys = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'publishedAt', 'title']);
  const isPrivileged = req.user && [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SURVEY_CREATOR].includes(req.user.role);

  const filter = {};
  const now = new Date();
  if (!isPrivileged || req.query.publicOnly === 'true') {
    filter.visibility = 'PUBLIC';
    filter.$and = [
      {
        $or: [
          { status: SURVEY_STATUS.PUBLISHED },
          { status: SURVEY_STATUS.SCHEDULED, startDate: { $lte: now } }
        ]
      },
      { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $gte: now } }] }
    ];
  } else if (req.query.status) {
    filter.status = req.query.status;
  }

  if (req.query.category) {
    const cat = await Category.findOne({ slug: String(req.query.category).toLowerCase() }).lean();
    if (cat) filter.categoryId = cat._id;
  } else if (req.query.categoryId) {
    filter.categoryId = req.query.categoryId;
  }

  if (req.query.featured === 'true') filter.featured = true;
  if (req.query.surveyType) filter.surveyType = req.query.surveyType;

  const searchRegex = buildSafeRegex(req.query.search);
  if (searchRegex) {
    filter.$or = [{ title: searchRegex }, { description: searchRegex }, { tags: searchRegex }];
  }

  const [items, total] = await Promise.all([
    Survey.find(filter).populate('categoryId', 'name slug').sort(sort).skip(skip).limit(limit).lean(),
    Survey.countDocuments(filter)
  ]);

  return sendPaginated(res, { message: 'Surveys fetched', data: items, page, limit, total });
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
