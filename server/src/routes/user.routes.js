import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { authenticate } from '../middleware/auth.js';
import { uploadMiddleware } from '../middleware/uploadMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  changePasswordSchema,
  updatePreferencesSchema,
  updateProfileSchema
} from '../validators/auth.validator.js';

const router = Router();

router.use(authenticate);

router.get('/profile', userController.getProfile);
router.patch('/profile', validateRequest(updateProfileSchema), userController.updateProfile);
router.patch('/change-password', validateRequest(changePasswordSchema), userController.changePassword);
router.post('/profile-image', uploadMiddleware.single('file'), userController.uploadProfileImage);
router.get('/participation', userController.getParticipationHistory);
router.get('/surveys', userController.getUserSurveys);
router.get('/votes', userController.getUserVotes);
router.get('/bookmarks', userController.getUserBookmarks);
router.get('/preferences', userController.getPreferences);
router.patch('/preferences', validateRequest(updatePreferencesSchema), userController.updatePreferences);
router.delete('/account', userController.deactivateAccount);

export default router;
