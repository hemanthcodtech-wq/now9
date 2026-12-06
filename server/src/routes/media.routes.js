import { Router } from 'express';
import * as mediaController from '../controllers/media.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { uploadMiddleware } from '../middleware/uploadMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

router.post('/upload', optionalAuthenticate, uploadMiddleware.single('file'), mediaController.uploadSingle);
router.post('/upload-multiple', authenticate, uploadMiddleware.array('files', 10), mediaController.uploadMultiple);
router.post('/presign', optionalAuthenticate, validateRequest(mediaController.presignSchema), mediaController.presignUpload);
router.get('/:id', authenticate, mediaController.getMedia);
router.get('/:id/access-url', optionalAuthenticate, mediaController.getAccessUrl);
router.delete('/:id', authenticate, mediaController.deleteMedia);

export default router;
