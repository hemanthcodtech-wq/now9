import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ROLES } from '../constants/roles.js';

const router = Router();
const adminRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

router.use(authenticate, authorizeRoles(...adminRoles));

router.get('/dashboard', adminController.getDashboard);
router.get('/analytics', adminController.getAnalytics);
router.get('/export', adminController.exportPlatformReport);

router.get('/users', adminController.listUsers);
router.get('/users/:id', adminController.getUserDetail);
router.patch('/users/:id/status', validateRequest(adminController.updateUserStatusSchema), adminController.updateUserStatus);
router.patch('/users/:id/role', validateRequest(adminController.updateUserRoleSchema), adminController.updateUserRole);
router.post('/users/:id/revoke-sessions', adminController.revokeUserSessions);

router.get('/surveys', adminController.listAdminSurveys);
router.get('/polls', adminController.listAdminPolls);
router.get('/responses', adminController.listAdminResponses);
router.get('/votes', adminController.listAdminVotes);
router.get('/audit-logs', adminController.listAuditLogs);
router.get('/activity', adminController.listActivity);
router.delete('/activity', adminController.clearActivity);

router.get('/settings', adminController.getSettings);
router.patch('/settings', validateRequest(adminController.updateSettingsSchema), adminController.updateSettings);
router.get('/smtp/status', adminController.getSmtpStatus);
router.post('/smtp/test', validateRequest(adminController.testSmtpSchema), adminController.sendSmtpTestEmail);

router.get('/contact-messages', adminController.listContactMessages);
router.patch('/contact-messages/:id', validateRequest(adminController.updateContactMessageSchema), adminController.updateContactMessage);

router.get('/reports', adminController.listReports);
router.get('/moderation/reports', adminController.listReports);
router.patch('/moderation/reports/:id', validateRequest(adminController.resolveReportSchema), adminController.resolveReport);

export default router;
