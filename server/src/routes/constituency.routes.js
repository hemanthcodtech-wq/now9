import { Router } from 'express';
import * as constituencyController from '../controllers/constituency.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();
const adminRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

router.get('/', constituencyController.listConstituencies);
router.get('/:key', constituencyController.getConstituency);

router.post(
  '/',
  authenticate,
  authorizeRoles(...adminRoles),
  validateRequest(constituencyController.upsertConstituencySchema),
  constituencyController.createConstituency
);

router.patch(
  '/:key',
  authenticate,
  authorizeRoles(...adminRoles),
  validateRequest(constituencyController.updateConstituencyMetaSchema),
  constituencyController.updateConstituency
);

router.put(
  '/:key/options',
  authenticate,
  authorizeRoles(...adminRoles),
  validateRequest(constituencyController.updateConstituencyOptionsSchema),
  constituencyController.updateConstituencyOptions
);

router.post(
  '/:key/options/reset',
  authenticate,
  authorizeRoles(...adminRoles),
  constituencyController.resetConstituencyOptions
);

export default router;
