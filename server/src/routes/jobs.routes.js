import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import * as jobsController from '../controllers/jobs.controller.js';

const router = Router();
const adminOnly = [authenticate, authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ADMIN)];

router.get('/', optionalAuthenticate, jobsController.listJobs);
router.post('/:id/view', jobsController.trackJobView);

router.post('/', ...adminOnly, validateRequest(jobsController.createJobSchema), jobsController.createJob);
router.patch('/:id', ...adminOnly, validateRequest(jobsController.updateJobSchema), jobsController.updateJob);
router.delete('/:id', ...adminOnly, jobsController.deleteJob);

export default router;
