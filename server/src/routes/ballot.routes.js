import { Router } from 'express';
import * as ballotController from '../controllers/ballot.controller.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { voteRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();

router.post('/', optionalAuthenticate, voteRateLimiter, validateRequest(ballotController.createBallotSchema), ballotController.castBallot);
router.get('/my-vote', optionalAuthenticate, ballotController.getMyBallot);
router.get('/standings', optionalAuthenticate, ballotController.getBallotStandings);
router.post('/reset', authenticate, authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN), ballotController.resetBallots);

export default router;
