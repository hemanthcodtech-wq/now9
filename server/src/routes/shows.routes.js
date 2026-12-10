import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { voteRateLimiter } from '../middleware/rateLimiter.js';
import * as showsController from '../controllers/shows.controller.js';

const router = Router();
const adminOnly = [authenticate, authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN)];

// Public Citizen Shows & Episodes & Fan Polls
router.get('/', optionalAuthenticate, showsController.listShows);
router.get('/:id', optionalAuthenticate, showsController.getShowDetail);
router.post('/episodes/:episodeId/view', showsController.trackEpisodeView);
router.post(
  '/polls/:pollId/vote',
  voteRateLimiter,
  optionalAuthenticate,
  validateRequest(showsController.voteShowPollSchema),
  showsController.voteShowPoll
);

// Admin Shows, Episodes & Episode Fan Polls Management
router.post('/', ...adminOnly, validateRequest(showsController.createShowSchema), showsController.createShow);
router.patch('/:id', ...adminOnly, validateRequest(showsController.updateShowSchema), showsController.updateShow);
router.delete('/:id', ...adminOnly, showsController.deleteShow);

router.post(
  '/:showId/episodes',
  ...adminOnly,
  validateRequest(showsController.createEpisodeSchema),
  showsController.createEpisode
);
router.patch(
  '/episodes/:episodeId',
  ...adminOnly,
  validateRequest(showsController.updateEpisodeSchema),
  showsController.updateEpisode
);
router.delete('/episodes/:episodeId', ...adminOnly, showsController.deleteEpisode);

router.post(
  '/:showId/polls',
  ...adminOnly,
  validateRequest(showsController.createShowPollSchema),
  showsController.createShowPoll
);
router.patch(
  '/polls/:pollId',
  ...adminOnly,
  validateRequest(showsController.updateShowPollSchema),
  showsController.updateShowPoll
);
router.delete('/polls/:pollId', ...adminOnly, showsController.deleteShowPoll);

export default router;
