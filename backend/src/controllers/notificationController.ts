import { Response } from 'express';
import {
  countUnreadNotifications,
  listDeliveryLogsForUser,
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
} from '../db/notificationRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { parsePositiveId } from '../utils/params';

export function listNotificationsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const notifications = listNotificationsForUser(req.user.id);
    res.status(200).json({ notifications });
  } catch {
    res.status(500).json({ error: 'Failed to load notifications' });
  }
}

export function unreadNotificationCountHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const unreadCount = countUnreadNotifications(req.user.id);
    res.status(200).json({ unreadCount });
  } catch {
    res.status(500).json({ error: 'Failed to load unread notification count' });
  }
}

export function markNotificationReadHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const notificationId = parsePositiveId(req.params.id);
  if (notificationId === null) {
    res.status(400).json({ error: 'Invalid notification ID' });
    return;
  }

  try {
    const notification = markNotificationRead(req.user.id, notificationId);
    if (!notification) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }
    res.status(200).json({ notification });
  } catch {
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
}

export function markAllNotificationsReadHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const updatedCount = markAllNotificationsRead(req.user.id);
    res.status(200).json({ updatedCount });
  } catch {
    res.status(500).json({ error: 'Failed to mark notifications as read' });
  }
}

export function listDeliveryLogsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const result = listDeliveryLogsForUser(req.user.id);
    res.status(200).json(result);
  } catch {
    res.status(500).json({ error: 'Failed to load delivery logs' });
  }
}
