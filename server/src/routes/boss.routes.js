import { Router } from 'express';
import * as bossController from '../controllers/boss.controller.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { voteRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();
const adminRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

router.get('/state', bossController.getBossState);
router.get('/contestants', bossController.listContestants);
router.post('/contestants', authenticate, authorizeRoles(...adminRoles), validateRequest(bossController.createContestantSchema), bossController.createContestant);
router.put('/contestants/:id', authenticate, authorizeRoles(...adminRoles), validateRequest(bossController.updateContestantSchema), bossController.updateContestant);
router.delete('/contestants/:id', authenticate, authorizeRoles(...adminRoles), bossController.deleteContestant);
router.post('/reset', authenticate, authorizeRoles(...adminRoles), bossController.resetVotes);
router.get('/my-vote', optionalAuthenticate, bossController.getMyBossVote);
router.post('/vote', optionalAuthenticate, voteRateLimiter, validateRequest(bossController.bossVoteSchema), bossController.voteContestant);

router.post('/tasks', authenticate, authorizeRoles(...adminRoles), validateRequest(bossController.createTaskSchema), bossController.createTask);
router.post('/tasks/:id/complete', authenticate, authorizeRoles(...adminRoles), validateRequest(bossController.completeTaskSchema), bossController.completeTask);
router.delete('/tasks/:id', authenticate, authorizeRoles(...adminRoles), bossController.deleteTask);

router.post('/videos', authenticate, authorizeRoles(...adminRoles), validateRequest(bossController.createBossVideoSchema), bossController.createBossVideo);
router.post('/videos/:id/view', bossController.trackBossVideoView);
router.delete('/videos/:id', authenticate, authorizeRoles(...adminRoles), bossController.deleteBossVideo);

router.post('/eliminate', authenticate, authorizeRoles(...adminRoles), validateRequest(bossController.eliminateSchema), bossController.eliminateContestant);
router.post('/crown-winner', authenticate, authorizeRoles(...adminRoles), validateRequest(bossController.crownWinnerSchema), bossController.crownBossWinner);

export default router;
