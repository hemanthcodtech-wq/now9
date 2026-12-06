import { AuditLog } from '../models/AuditLog.js';
import { redactSensitive, logger } from '../config/logger.js';

export async function recordAuditLog({
  actorId = null,
  actorRole = 'SYSTEM',
  action,
  resourceType,
  resourceId = '',
  changes = {},
  req = null
}) {
  try {
    await AuditLog.create({
      actorId,
      actorRole,
      action,
      resourceType,
      resourceId: String(resourceId || ''),
      sanitizedChanges: redactSensitive(changes),
      requestId: req?.requestId || '',
      ipAddress: req?.ip || ''
    });
  } catch (err) {
    logger.warn('Failed to write audit log', { action, error: err.message });
  }
}
