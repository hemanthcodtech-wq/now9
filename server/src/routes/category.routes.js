import { Router } from 'express';
import * as categoryController from '../controllers/category.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();

router.get('/', categoryController.listCategories);
router.get('/:id', categoryController.getCategory);
router.patch(
  '/reorder',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateRequest(categoryController.reorderCategoriesSchema),
  categoryController.reorderCategories
);
router.post(
  '/',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateRequest(categoryController.categoryBodySchema),
  categoryController.createCategory
);
router.patch(
  '/:id',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateRequest(categoryController.categoryUpdateSchema),
  categoryController.updateCategory
);
router.delete(
  '/:id',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  categoryController.deleteCategory
);

export default router;
