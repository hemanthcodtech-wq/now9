import { Router } from 'express';
import * as communityController from '../controllers/community.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { communityRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

router.get('/comments', communityController.listComments);
router.post('/comments', authenticate, communityRateLimiter, validateRequest(communityController.commentSchema), communityController.createComment);
router.patch('/comments/:id', authenticate, validateRequest(communityController.updateCommentSchema), communityController.updateComment);
router.delete('/comments/:id', authenticate, communityController.deleteComment);

router.post('/reactions', optionalAuthenticate, communityRateLimiter, validateRequest(communityController.reactionSchema), communityController.upsertReaction);
router.delete('/reactions/:id', authenticate, communityController.deleteReaction);

router.get('/bookmarks', authenticate, communityController.listBookmarks);
router.post('/bookmarks', authenticate, validateRequest(communityController.bookmarkSchema), communityController.createBookmark);
router.delete('/bookmarks/:id', authenticate, communityController.deleteBookmark);

router.post('/reports', optionalAuthenticate, communityRateLimiter, validateRequest(communityController.reportSchema), communityController.submitReport);

export default router;
