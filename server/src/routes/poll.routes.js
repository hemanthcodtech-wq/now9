import { Router } from 'express';
import * as pollController from '../controllers/poll.controller.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { voteRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';
import {
  castVoteSchema,
  createPollSchema,
  schedulePollSchema,
  updatePollSchema
} from '../validators/poll.validator.js';

const router = Router();
const creatorRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SURVEY_CREATOR];

router.get('/featured', pollController.listFeaturedPolls);
router.get('/trending', pollController.listTrendingPolls);
router.get('/upcoming', pollController.listUpcomingPolls);
router.get('/completed', pollController.listCompletedPolls);
router.get('/by-slug/:slug', optionalAuthenticate, pollController.getPollBySlug);

router.get('/', optionalAuthenticate, pollController.listPolls);
router.get('/:id', optionalAuthenticate, pollController.getPoll);
router.post('/', authenticate, authorizeRoles(...creatorRoles), validateRequest(createPollSchema), pollController.createPoll);
router.patch('/:id', authenticate, authorizeRoles(...creatorRoles), validateRequest(updatePollSchema), pollController.updatePoll);
router.delete('/:id', authenticate, authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN), pollController.deletePoll);

router.post('/:id/publish', authenticate, authorizeRoles(...creatorRoles), pollController.publishPoll);
router.post('/:id/schedule', authenticate, authorizeRoles(...creatorRoles), validateRequest(schedulePollSchema), pollController.schedulePoll);
router.post('/:id/pause', authenticate, authorizeRoles(...creatorRoles), pollController.pausePoll);
router.post('/:id/resume', authenticate, authorizeRoles(...creatorRoles), pollController.resumePoll);
router.post('/:id/close', authenticate, authorizeRoles(...creatorRoles), pollController.closePoll);
router.post('/:id/archive', authenticate, authorizeRoles(...creatorRoles), pollController.archivePoll);

router.post('/:id/vote', optionalAuthenticate, voteRateLimiter, validateRequest(castVoteSchema), pollController.votePoll);
router.get('/:id/my-vote', optionalAuthenticate, pollController.getMyVote);
router.get('/:id/results', optionalAuthenticate, pollController.getPollResults);
router.get('/:id/analytics', authenticate, authorizeRoles(...creatorRoles), pollController.getPollAnalytics);
router.get('/:id/export', authenticate, authorizeRoles(...creatorRoles), pollController.exportPollResults);

export default router;
