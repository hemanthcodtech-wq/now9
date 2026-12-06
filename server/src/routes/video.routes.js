import { Router } from 'express';
import * as videoController from '../controllers/video.controller.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { communityRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();

router.get('/', optionalAuthenticate, videoController.listVideos);
router.post('/', optionalAuthenticate, communityRateLimiter, validateRequest(videoController.createVideoSchema), videoController.createVideo);
router.post('/:id/like', optionalAuthenticate, communityRateLimiter, videoController.toggleVideoLike);
router.post('/:id/comments', optionalAuthenticate, communityRateLimiter, validateRequest(videoController.videoCommentSchema), videoController.addVideoComment);
router.patch(
  '/:id/moderation',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateRequest(videoController.moderateVideoSchema),
  videoController.moderateVideo
);
router.delete('/:id', authenticate, videoController.deleteVideo);

export default router;
