import { Router } from 'express';
import * as newsController from '../controllers/news.controller.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();

router.get('/', newsController.listNews);
router.post('/:id/read', optionalAuthenticate, newsController.markNewsRead);
router.post(
  '/',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateRequest(newsController.createNewsSchema),
  newsController.createNews
);
router.patch(
  '/:id',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateRequest(newsController.updateNewsSchema),
  newsController.updateNews
);
router.delete(
  '/:id',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  newsController.deleteNews
);

export default router;
