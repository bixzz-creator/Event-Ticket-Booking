import { getDatabase } from './database';
import { findUserById } from './userRepository';
import {
  NOTIFICATION_DELIVERY_NOTICE,
  buildNotificationCopy,
  buildSimulatedSmsRecipient,
  type DeliveryLogRecord,
  type NotificationRecord,
  type NotificationType,
} from '../services/notifications';

function parseMetadata(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // ignore malformed metadata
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
  is_read: number;
  created_at: string;
}): NotificationRecord {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    message: row.message,
    metadata: parseMetadata(row.metadata_json),
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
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
  is_simulated: number;
  created_at: string;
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
    createdAt: row.created_at,
  };
}

export function createNotificationWithDelivery(input: {
  userId: number;
  type: NotificationType;
  eventName?: string;
  bookingId?: number;
  amount?: number;
  metadata?: Record<string, unknown>;
}): NotificationRecord {
  const db = getDatabase();
  const user = findUserById(input.userId);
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

  const created = db.transaction(() => {
    const insertResult = db
      .prepare(
        `INSERT INTO notifications (user_id, type, title, message, metadata_json, is_read)
         VALUES (?, ?, ?, ?, ?, 0)`
      )
      .run(input.userId, input.type, copy.title, copy.message, JSON.stringify(metadata));

    const notificationId = Number(insertResult.lastInsertRowid);

    db.prepare(
      `INSERT INTO notification_delivery_logs (
         notification_id, user_id, channel, recipient, subject_or_preview, body, status, is_simulated
       ) VALUES (?, ?, 'email', ?, ?, ?, 'simulated_sent', 1)`
    ).run(notificationId, input.userId, email, copy.title, copy.message);

    db.prepare(
      `INSERT INTO notification_delivery_logs (
         notification_id, user_id, channel, recipient, subject_or_preview, body, status, is_simulated
       ) VALUES (?, ?, 'sms', ?, ?, ?, 'simulated_sent', 1)`
    ).run(
      notificationId,
      input.userId,
      buildSimulatedSmsRecipient(email),
      copy.title,
      copy.message
    );

    const row = db
      .prepare(
        `SELECT id, user_id, type, title, message, metadata_json, is_read, created_at
         FROM notifications WHERE id = ?`
      )
      .get(notificationId) as {
      id: number;
      user_id: number;
      type: string;
      title: string;
      message: string;
      metadata_json: string;
      is_read: number;
      created_at: string;
    };

    return mapNotification(row);
  })();

  return created;
}

export function listNotificationsForUser(userId: number): NotificationRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, user_id, type, title, message, metadata_json, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC, id DESC`
    )
    .all(userId) as Array<{
    id: number;
    user_id: number;
    type: string;
    title: string;
    message: string;
    metadata_json: string;
    is_read: number;
    created_at: string;
  }>;
  return rows.map(mapNotification);
}

export function countUnreadNotifications(userId: number): number {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0`
    )
    .get(userId) as { count: number };
  return Number(row.count);
}

export function markNotificationRead(
  userId: number,
  notificationId: number
): NotificationRecord | undefined {
  const db = getDatabase();
  const existing = db
    .prepare(
      `SELECT id FROM notifications WHERE id = ? AND user_id = ?`
    )
    .get(notificationId, userId) as { id: number } | undefined;
  if (!existing) {
    return undefined;
  }

  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(
    notificationId,
    userId
  );

  const row = db
    .prepare(
      `SELECT id, user_id, type, title, message, metadata_json, is_read, created_at
       FROM notifications WHERE id = ?`
    )
    .get(notificationId) as {
    id: number;
    user_id: number;
    type: string;
    title: string;
    message: string;
    metadata_json: string;
    is_read: number;
    created_at: string;
  };
  return mapNotification(row);
}

export function markAllNotificationsRead(userId: number): number {
  const db = getDatabase();
  const result = db
    .prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`)
    .run(userId);
  return Number(result.changes);
}

export function listDeliveryLogsForUser(userId: number): {
  notice: string;
  logs: DeliveryLogRecord[];
} {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, notification_id, user_id, channel, recipient, subject_or_preview, body,
              status, is_simulated, created_at
       FROM notification_delivery_logs
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC, id DESC`
    )
    .all(userId) as Array<{
    id: number;
    notification_id: number;
    user_id: number;
    channel: 'email' | 'sms';
    recipient: string;
    subject_or_preview: string;
    body: string;
    status: string;
    is_simulated: number;
    created_at: string;
  }>;

  return {
    notice: NOTIFICATION_DELIVERY_NOTICE,
    logs: rows.map(mapDeliveryLog),
  };
}
