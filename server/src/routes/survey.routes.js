import { Router } from 'express';
import * as surveyController from '../controllers/survey.controller.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { voteRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';
import {
  addQuestionSchema,
  createSurveySchema,
  questionTemplateSchema,
  reorderQuestionsSchema,
  saveSurveyResponseSchema,
  scheduleSurveySchema,
  surveyDecisionSchema,
  updateQuestionSchema,
  updateSurveySchema
} from '../validators/survey.validator.js';

const router = Router();
const creatorRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SURVEY_CREATOR];

// Static routes before dynamic :id
router.get('/templates', authenticate, authorizeRoles(...creatorRoles), surveyController.listQuestionTemplates);
router.post('/templates', authenticate, authorizeRoles(...creatorRoles), validateRequest(questionTemplateSchema), surveyController.createQuestionTemplate);
router.delete('/templates/:templateId', authenticate, authorizeRoles(...creatorRoles), surveyController.deleteQuestionTemplate);

router.get('/featured', surveyController.listFeaturedSurveys);
router.get('/trending', surveyController.listTrendingSurveys);
router.get('/upcoming', surveyController.listUpcomingSurveys);
router.get('/by-slug/:slug', optionalAuthenticate, surveyController.getSurveyBySlug);

router.get('/', optionalAuthenticate, surveyController.listSurveys);
router.get('/:id', optionalAuthenticate, surveyController.getSurvey);
router.post('/', authenticate, authorizeRoles(...creatorRoles), validateRequest(createSurveySchema), surveyController.createSurvey);
router.patch('/:id', authenticate, authorizeRoles(...creatorRoles), validateRequest(updateSurveySchema), surveyController.updateSurvey);
router.delete('/:id', authenticate, authorizeRoles(...creatorRoles), surveyController.deleteSurvey);

// Questions
router.patch('/:id/questions/reorder', authenticate, authorizeRoles(...creatorRoles), validateRequest(reorderQuestionsSchema), surveyController.reorderQuestions);
router.post('/:id/questions', authenticate, authorizeRoles(...creatorRoles), validateRequest(addQuestionSchema), surveyController.addQuestion);
router.patch('/:id/questions/:questionId', authenticate, authorizeRoles(...creatorRoles), validateRequest(updateQuestionSchema), surveyController.updateQuestion);
router.delete('/:id/questions/:questionId', authenticate, authorizeRoles(...creatorRoles), surveyController.deleteQuestion);

// Lifecycle
router.post('/:id/publish', authenticate, authorizeRoles(...creatorRoles), surveyController.publishSurvey);
router.post('/:id/schedule', authenticate, authorizeRoles(...creatorRoles), validateRequest(scheduleSurveySchema), surveyController.scheduleSurvey);
router.post('/:id/pause', authenticate, authorizeRoles(...creatorRoles), surveyController.pauseSurvey);
router.post('/:id/resume', authenticate, authorizeRoles(...creatorRoles), surveyController.resumeSurvey);
router.post('/:id/close', authenticate, authorizeRoles(...creatorRoles), surveyController.closeSurvey);
router.post('/:id/archive', authenticate, authorizeRoles(...creatorRoles), surveyController.archiveSurvey);
router.post('/:id/duplicate', authenticate, authorizeRoles(...creatorRoles), surveyController.duplicateSurvey);

// Participation & Responses
router.post('/:id/start', optionalAuthenticate, voteRateLimiter, surveyController.startSurvey);
router.post('/:id/responses', optionalAuthenticate, voteRateLimiter, validateRequest(saveSurveyResponseSchema), surveyController.submitSurveyDirect);
router.patch('/:id/responses/:responseId', optionalAuthenticate, voteRateLimiter, validateRequest(saveSurveyResponseSchema), surveyController.updateSurveyProgress);
router.post('/:id/responses/:responseId/submit', optionalAuthenticate, voteRateLimiter, surveyController.finalizeSurveyResponse);

// Results, Analytics & Export
router.post('/:id/decision', authenticate, authorizeRoles(...creatorRoles), validateRequest(surveyDecisionSchema), surveyController.saveSurveyDecision);
router.get('/:id/results', optionalAuthenticate, surveyController.getSurveyResults);
router.get('/:id/analytics', authenticate, authorizeRoles(...creatorRoles), surveyController.getSurveyAnalytics);
router.get('/:id/responses', authenticate, authorizeRoles(...creatorRoles), surveyController.listSurveyResponses);
router.get('/:id/export', authenticate, authorizeRoles(...creatorRoles), surveyController.exportSurveyResponses);

export default router;
