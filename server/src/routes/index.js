import { Router } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import publicRoutes from './public.routes.js';
import surveyRoutes from './survey.routes.js';
import pollRoutes from './poll.routes.js';
import ballotRoutes from './ballot.routes.js';
import constituencyRoutes from './constituency.routes.js';
import categoryRoutes from './category.routes.js';
import adminRoutes from './admin.routes.js';
import bannerRoutes from './banner.routes.js';
import mediaRoutes from './media.routes.js';
import notificationRoutes from './notification.routes.js';
import communityRoutes from './community.routes.js';
import newsRoutes from './news.routes.js';
import broadcastRoutes from './broadcast.routes.js';
import videoRoutes from './video.routes.js';
import bossRoutes from './boss.routes.js';
import showsRoutes from './shows.routes.js';
import jobsRoutes from './jobs.routes.js';
import socialRoutes from './social.routes.js';
import { isDatabaseReady } from '../config/database.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = Router();

router.get('/health', (_req, res) => {
  return sendSuccess(res, {
    message: 'NOW 9 API healthy',
    data: {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime())
    }
  });
});

router.get('/ready', (_req, res) => {
  if (!isDatabaseReady()) {
    return sendError(res, {
      statusCode: 503,
      message: 'Database connection is not ready',
      code: 'DATABASE_NOT_READY'
    });
  }
  return sendSuccess(res, {
    message: 'NOW 9 API ready',
    data: { status: 'ready', database: 'connected' }
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/public', publicRoutes);
router.use('/surveys', surveyRoutes);
router.use('/polls', pollRoutes);
router.use('/ballots', ballotRoutes);
router.use('/constituencies', constituencyRoutes);
router.use('/categories', categoryRoutes);
router.use('/admin', adminRoutes);
router.use('/banners', bannerRoutes);
router.use('/media', mediaRoutes);
router.use('/notifications', notificationRoutes);
router.use('/news', newsRoutes);
router.use('/broadcasts', broadcastRoutes);
router.use('/videos', videoRoutes);
router.use('/boss', bossRoutes);
router.use('/shows', showsRoutes);
router.use('/jobs', jobsRoutes);
router.use('/social', socialRoutes);
router.use('/', communityRoutes);

export default router;
