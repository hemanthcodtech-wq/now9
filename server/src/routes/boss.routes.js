import { Router } from 'express';
import * as bossController from '../controllers/boss.controller.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { voteRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();
const adminRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

router.get('/contestants', bossController.listContestants);
router.post('/contestants', authenticate, authorizeRoles(...adminRoles), validateRequest(bossController.createContestantSchema), bossController.createContestant);
router.put('/contestants/:id', authenticate, authorizeRoles(...adminRoles), validateRequest(bossController.updateContestantSchema), bossController.updateContestant);
router.delete('/contestants/:id', authenticate, authorizeRoles(...adminRoles), bossController.deleteContestant);
router.post('/reset', authenticate, authorizeRoles(...adminRoles), bossController.resetVotes);
router.post('/vote', optionalAuthenticate, voteRateLimiter, validateRequest(bossController.bossVoteSchema), bossController.voteContestant);

export default router;
