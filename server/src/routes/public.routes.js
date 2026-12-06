import { Router } from 'express';
import * as publicController from '../controllers/public.controller.js';
import { optionalAuthenticate } from '../middleware/auth.js';
import { communityRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

router.get('/home', publicController.getHomePayload);
router.get('/statistics', publicController.getPublicStatistics);
router.get('/settings', publicController.getPublicSettings);
router.get('/banners', publicController.getPublicBanners);
router.get('/categories', publicController.getPublicCategories);
router.get('/announcements', publicController.getPublicAnnouncements);
router.get('/search', publicController.publicSearch);
router.post('/contact', communityRateLimiter, validateRequest(publicController.contactSchema), publicController.submitContactMessage);
router.post('/sessions/citizen', optionalAuthenticate, validateRequest(publicController.citizenSessionSchema), publicController.recordCitizenSession);
router.post('/activity', optionalAuthenticate, communityRateLimiter, validateRequest(publicController.customerActivitySchema), publicController.recordPublicActivity);

export default router;
