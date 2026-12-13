import { getDatabase } from './database';

export type ReviewModerationStatus = 'pending' | 'approved' | 'hidden';

export interface ReviewRecord {
  id: number;
  userId: number;
  eventId: number;
  rating: number;
  body: string;
  moderationStatus: ReviewModerationStatus;
  createdAt: string;
  updatedAt: string;
  userName?: string;
}

function mapReview(row: {
  id: number;
  user_id: number;
  event_id: number;
  rating: number;
  body: string;
  moderation_status: ReviewModerationStatus;
  created_at: string;
  updated_at: string;
  user_name?: string;
}): ReviewRecord {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    rating: row.rating,
    body: row.body,
    moderationStatus: row.moderation_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.user_name !== undefined ? { userName: row.user_name } : {}),
  };
}

export function userHasConfirmedBooking(userId: number, eventId: number): boolean {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT id FROM bookings
       WHERE user_id = ? AND event_id = ? AND status = 'confirmed'
       LIMIT 1`
    )
    .get(userId, eventId) as { id: number } | undefined;
  return Boolean(row);
}

export function findReviewById(reviewId: number): ReviewRecord | undefined {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT id, user_id, event_id, rating, body, moderation_status, created_at, updated_at
       FROM reviews WHERE id = ?`
    )
    .get(reviewId) as
    | {
        id: number;
        user_id: number;
        event_id: number;
        rating: number;
        body: string;
        moderation_status: ReviewModerationStatus;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  return row ? mapReview(row) : undefined;
}

export function listApprovedReviewsForEvent(eventId: number): ReviewRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT r.id, r.user_id, r.event_id, r.rating, r.body, r.moderation_status,
              r.created_at, r.updated_at, u.name AS user_name
       FROM reviews r
       INNER JOIN users u ON u.id = r.user_id
       WHERE r.event_id = ? AND r.moderation_status = 'approved'
       ORDER BY r.created_at DESC, r.id DESC`
    )
    .all(eventId) as Array<{
    id: number;
    user_id: number;
    event_id: number;
    rating: number;
    body: string;
    moderation_status: ReviewModerationStatus;
    created_at: string;
    updated_at: string;
    user_name: string;
  }>;

  return rows.map(mapReview);
}

export function createReview(input: {
  userId: number;
  eventId: number;
  rating: number;
  body: string;
}): ReviewRecord {
  const db = getDatabase();
  const result = db
    .prepare(
      `INSERT INTO reviews (user_id, event_id, rating, body, moderation_status)
       VALUES (?, ?, ?, ?, 'pending')`
    )
    .run(input.userId, input.eventId, input.rating, input.body);

  const created = findReviewById(Number(result.lastInsertRowid));
  if (!created) {
    throw new Error('Failed to load created review');
  }
  return created;
}

export function updateReview(
  reviewId: number,
  input: { rating: number; body: string }
): ReviewRecord | undefined {
  const db = getDatabase();
  const result = db
    .prepare(
      `UPDATE reviews
       SET rating = ?, body = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .run(input.rating, input.body, reviewId);

  if (result.changes === 0) {
    return undefined;
  }
  return findReviewById(reviewId);
}

export function deleteReview(reviewId: number): boolean {
  const db = getDatabase();
  const result = db.prepare(`DELETE FROM reviews WHERE id = ?`).run(reviewId);
  return result.changes > 0;
}

export function moderateReview(
  reviewId: number,
  moderationStatus: ReviewModerationStatus
): ReviewRecord | undefined {
  const db = getDatabase();
  const result = db
    .prepare(
      `UPDATE reviews
       SET moderation_status = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .run(moderationStatus, reviewId);

  if (result.changes === 0) {
    return undefined;
  }
  return findReviewById(reviewId);
}

export function eventExists(eventId: number): boolean {
  const db = getDatabase();
  const row = db
    .prepare(`SELECT id FROM events WHERE id = ?`)
    .get(eventId) as { id: number } | undefined;
  return Boolean(row);
}
