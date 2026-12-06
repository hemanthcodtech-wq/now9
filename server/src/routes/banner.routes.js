import { Router } from 'express';
import * as bannerController from '../controllers/banner.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();
const adminRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

router.get('/', bannerController.listBanners);
router.patch('/reorder', authenticate, authorizeRoles(...adminRoles), bannerController.reorderBanners);
router.post('/', authenticate, authorizeRoles(...adminRoles), validateRequest(bannerController.bannerSchema), bannerController.createBanner);
router.patch('/:id', authenticate, authorizeRoles(...adminRoles), validateRequest({ body: bannerController.bannerSchema.body.partial() }), bannerController.updateBanner);
router.delete('/:id', authenticate, authorizeRoles(...adminRoles), bannerController.deleteBanner);

export default router;
