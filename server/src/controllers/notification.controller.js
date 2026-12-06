import { z } from 'zod';
import { Notification } from '../models/Notification.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { parsePagination } from '../utils/pagination.js';
import { NotFoundError } from '../utils/ApiError.js';
import { emitSocketEvent } from '../sockets/index.js';

export const announceSchema = {
  body: z.object({
    title: z.string().trim().min(2).max(200),
    message: z.string().trim().min(2).max(1000),
    resourceType: z.string().optional(),
    resourceId: z.string().optional()
  })
};

export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt']);
  const filter = req.user
    ? { $or: [{ userId: req.user._id }, { isBroadcast: true }] }
    : { isBroadcast: true };

  const [items, total] = await Promise.all([
    Notification.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter)
  ]);

  return sendPaginated(res, { data: items, page, limit, total });
});

export const getUnreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({
    userId: req.user._id,
    read: false
  });
  return sendSuccess(res, { data: { unreadCount: count } });
});

export const markAsRead = asyncHandler(async (req, res) => {
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { $set: { read: true, readAt: new Date() } },
    { new: true }
  );
  if (!notif) throw new NotFoundError('Notification not found');
  return sendSuccess(res, { message: 'Marked as read', data: notif });
});

export const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { userId: req.user._id, read: false },
    { $set: { read: true, readAt: new Date() } }
  );
  return sendSuccess(res, { message: 'All notifications marked as read' });
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const deleted = await Notification.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
  if (!deleted) throw new NotFoundError('Notification not found');
  return sendSuccess(res, { message: 'Notification deleted' });
});

export const createAnnouncement = asyncHandler(async (req, res) => {
  const notif = await Notification.create({
    isBroadcast: true,
    title: req.body.title,
    message: req.body.message,
    notificationType: 'ANNOUNCEMENT',
    resourceType: req.body.resourceType || '',
    resourceId: req.body.resourceId || ''
  });
  emitSocketEvent('public', 'notification:announcement', notif);
  return sendSuccess(res, { statusCode: 201, message: 'Announcement published', data: notif });
});
