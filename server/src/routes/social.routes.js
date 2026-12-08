import { Router } from 'express';
import * as socialController from '../controllers/social.controller.js';
import { optionalAuthenticate } from '../middleware/auth.js';
import { communityRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

router.get('/feed', optionalAuthenticate, socialController.getSocialFeed);
router.get('/stories', optionalAuthenticate, socialController.getSocialStories);
router.get('/live', optionalAuthenticate, socialController.getActiveLiveStreams);
router.get('/profile/:handle', optionalAuthenticate, socialController.getCreatorProfile);

router.post(
  '/posts',
  optionalAuthenticate,
  communityRateLimiter,
  validateRequest(socialController.createSocialPostSchema),
  socialController.createSocialPost
);
router.delete('/posts/:id', optionalAuthenticate, socialController.deleteSocialPost);

router.post(
  '/live/start',
  optionalAuthenticate,
  communityRateLimiter,
  validateRequest(socialController.startLiveStreamSchema),
  socialController.startCitizenLiveStream
);
router.post('/live/:id/end', optionalAuthenticate, socialController.endCitizenLiveStream);

router.post('/posts/:id/like', optionalAuthenticate, communityRateLimiter, socialController.togglePostLike);
router.post('/posts/:id/save', optionalAuthenticate, communityRateLimiter, socialController.togglePostSave);
router.post('/posts/:id/view', socialController.trackPostView);
router.post('/posts/:id/share', socialController.trackPostShare);

router.get('/posts/:id/comments', socialController.listPostComments);
router.post(
  '/posts/:id/comments',
  optionalAuthenticate,
  communityRateLimiter,
  validateRequest(socialController.socialCommentSchema),
  socialController.addPostComment
);

router.post(
  '/follow',
  optionalAuthenticate,
  communityRateLimiter,
  validateRequest(socialController.followSchema),
  socialController.toggleFollow
);

export default router;
