import { Router } from 'express';
import * as broadcastController from '../controllers/broadcast.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();

router.get('/', broadcastController.listBroadcasts);
router.post(
  '/start',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateRequest(broadcastController.startBroadcastSchema),
  broadcastController.startBroadcast
);
router.post(
  '/stop',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  broadcastController.stopBroadcast
);
router.delete(
  '/:id',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  broadcastController.deleteBroadcast
);

export default router;
