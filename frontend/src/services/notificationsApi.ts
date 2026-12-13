import { apiRequest } from './api';
import type {
  AppNotification,
  MarkAllReadResponse,
  NotificationsResponse,
  UnreadCountResponse,
} from '../types/notifications';

export function getUnreadNotificationCountApi(): Promise<UnreadCountResponse> {
  return apiRequest<UnreadCountResponse>('/api/notifications/unread-count');
}

export function listNotificationsApi(): Promise<NotificationsResponse> {
  return apiRequest<NotificationsResponse>('/api/notifications');
}

export function markNotificationReadApi(
  notificationId: number
): Promise<{ notification: AppNotification }> {
  return apiRequest<{ notification: AppNotification }>(
    `/api/notifications/${notificationId}/read`,
    { method: 'PATCH' }
  );
}

export function markAllNotificationsReadApi(): Promise<MarkAllReadResponse> {
  return apiRequest<MarkAllReadResponse>('/api/notifications/read-all', {
    method: 'POST',
  });
}
