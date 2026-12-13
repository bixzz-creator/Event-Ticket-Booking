import type { PostgresExecutor } from './types';
import { findUserById } from './userRepository';
import {
  NOTIFICATION_DELIVERY_NOTICE,
  buildNotificationCopy,
  buildSimulatedSmsRecipient,
  type DeliveryLogRecord,
  type NotificationRecord,
  type NotificationType,
} from '../../services/notifications';

function parseMetadata(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // ignore
  }
  return {};
}

function mapNotification(row: {
  id: number;
  user_id: number;
  type: string;
  title: string;
  message: string;
  metadata_json: string;
  is_read: boolean;
  created_at: string | Date;
}): NotificationRecord {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    message: row.message,
    metadata: parseMetadata(row.metadata_json),
    isRead: Boolean(row.is_read),
    createdAt:
      typeof row.created_at === 'string' ? row.created_at : row.created_at.toISOString(),
  };
}

function mapDeliveryLog(row: {
  id: number;
  notification_id: number;
  user_id: number;
  channel: 'email' | 'sms';
  recipient: string;
  subject_or_preview: string;
  body: string;
  status: string;
  is_simulated: boolean;
  created_at: string | Date;
}): DeliveryLogRecord {
  return {
    id: row.id,
    notificationId: row.notification_id,
    userId: row.user_id,
    channel: row.channel,
    recipient: row.recipient,
    subjectOrPreview: row.subject_or_preview,
    body: row.body,
    status: row.status,
    isSimulated: Boolean(row.is_simulated),
    createdAt:
      typeof row.created_at === 'string' ? row.created_at : row.created_at.toISOString(),
  };
}

export async function createNotificationWithDelivery(
  db: PostgresExecutor,
  input: {
    userId: number;
    type: NotificationType;
    eventName?: string;
    bookingId?: number;
    amount?: number;
    metadata?: Record<string, unknown>;
  }
): Promise<NotificationRecord> {
  const user = await findUserById(db, input.userId);
  const email = user?.email ?? `user-${input.userId}@eventhub.demo`;
  const copy = buildNotificationCopy(input.type, {
    eventName: input.eventName,
    bookingId: input.bookingId,
    amount: input.amount,
  });
  const metadata = {
    ...(input.metadata ?? {}),
    ...(input.bookingId !== undefined ? { bookingId: input.bookingId } : {}),
    ...(input.eventName !== undefined ? { eventName: input.eventName } : {}),
  };

  const inserted = await db.query<{
    id: number;
    user_id: number;
    type: string;
    title: string;
    message: string;
    metadata_json: string;
    is_read: boolean;
    created_at: string | Date;
  }>(
    `INSERT INTO notifications (user_id, type, title, message, metadata_json, is_read)
     VALUES ($1, $2, $3, $4, $5, FALSE)
     RETURNING id, user_id, type, title, message, metadata_json, is_read, created_at`,
    [input.userId, input.type, copy.title, copy.message, JSON.stringify(metadata)]
  );
  const notification = inserted.rows[0];

  await db.query(
    `INSERT INTO notification_delivery_logs (
       notification_id, user_id, channel, recipient, subject_or_preview, body, status, is_simulated
     ) VALUES ($1, $2, 'email', $3, $4, $5, 'simulated_sent', TRUE)`,
    [notification.id, input.userId, email, copy.title, copy.message]
  );
  await db.query(
    `INSERT INTO notification_delivery_logs (
       notification_id, user_id, channel, recipient, subject_or_preview, body, status, is_simulated
     ) VALUES ($1, $2, 'sms', $3, $4, $5, 'simulated_sent', TRUE)`,
    [
      notification.id,
      input.userId,
      buildSimulatedSmsRecipient(email),
      copy.title,
      copy.message,
    ]
  );

  return mapNotification(notification);
}

export async function listNotificationsForUser(
  db: PostgresExecutor,
  userId: number
): Promise<NotificationRecord[]> {
  const result = await db.query<{
    id: number;
    user_id: number;
    type: string;
    title: string;
    message: string;
    metadata_json: string;
    is_read: boolean;
    created_at: string | Date;
  }>(
    `SELECT id, user_id, type, title, message, metadata_json, is_read, created_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId]
  );
  return result.rows.map(mapNotification);
}

export async function countUnreadNotifications(
  db: PostgresExecutor,
  userId: number
): Promise<number> {
  const result = await db.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function markNotificationRead(
  db: PostgresExecutor,
  userId: number,
  notificationId: number
): Promise<NotificationRecord | undefined> {
  const result = await db.query<{
    id: number;
    user_id: number;
    type: string;
    title: string;
    message: string;
    metadata_json: string;
    is_read: boolean;
    created_at: string | Date;
  }>(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, type, title, message, metadata_json, is_read, created_at`,
    [notificationId, userId]
  );
  const row = result.rows[0];
  return row ? mapNotification(row) : undefined;
}

export async function markAllNotificationsRead(
  db: PostgresExecutor,
  userId: number
): Promise<number> {
  const result = await db.query(
    `UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return result.rowCount ?? 0;
}

export async function listDeliveryLogsForUser(
  db: PostgresExecutor,
  userId: number
): Promise<{ notice: string; logs: DeliveryLogRecord[] }> {
  const result = await db.query<{
    id: number;
    notification_id: number;
    user_id: number;
    channel: 'email' | 'sms';
    recipient: string;
    subject_or_preview: string;
    body: string;
    status: string;
    is_simulated: boolean;
    created_at: string | Date;
  }>(
    `SELECT id, notification_id, user_id, channel, recipient, subject_or_preview, body,
            status, is_simulated, created_at
     FROM notification_delivery_logs
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId]
  );
  return {
    notice: NOTIFICATION_DELIVERY_NOTICE,
    logs: result.rows.map(mapDeliveryLog),
  };
}
