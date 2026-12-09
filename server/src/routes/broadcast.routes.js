import { Router } from 'express';
import * as broadcastController from '../controllers/broadcast.controller.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { communityRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();
const adminRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

router.get('/', broadcastController.listBroadcasts);
router.get('/analytics', authenticate, authorizeRoles(...adminRoles), broadcastController.getBroadcastAnalytics);

router.post(
  '/recordings',
  authenticate,
  authorizeRoles(...adminRoles),
  validateRequest(broadcastController.saveRecordingSchema),
  broadcastController.saveRecording
);

router.post(
  '/schedule',
  authenticate,
  authorizeRoles(...adminRoles),
  validateRequest(broadcastController.scheduleBroadcastSchema),
  broadcastController.scheduleBroadcast
);

router.post(
  '/start',
  authenticate,
  authorizeRoles(...adminRoles),
  validateRequest(broadcastController.startBroadcastSchema),
  broadcastController.startBroadcast
);

router.post(
  '/stop',
  authenticate,
  authorizeRoles(...adminRoles),
  validateRequest(broadcastController.stopBroadcastSchema),
  broadcastController.stopBroadcast
);

router.post(
  '/:id/end',
  authenticate,
  authorizeRoles(...adminRoles),
  validateRequest(broadcastController.stopBroadcastSchema),
  broadcastController.stopBroadcast
);

router.patch(
  '/:id',
  authenticate,
  authorizeRoles(...adminRoles),
  validateRequest(broadcastController.updateBroadcastSchema),
  broadcastController.updateBroadcast
);

router.delete(
  '/:id',
  authenticate,
  authorizeRoles(...adminRoles),
  broadcastController.deleteBroadcast
);

// Public Citizen & Admin Broadcast Live Chat (persisted for replay)
router.get('/:id/chat', broadcastController.listBroadcastChat);
router.post(
  '/:id/chat',
  optionalAuthenticate,
  communityRateLimiter,
  validateRequest(broadcastController.postBroadcastChatSchema),
  broadcastController.postBroadcastChat
);
router.delete(
  '/:id/chat/:messageId',
  authenticate,
  authorizeRoles(...adminRoles),
  broadcastController.deleteBroadcastChatMessage
);

export default router;
