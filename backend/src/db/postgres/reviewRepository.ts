import type { PostgresExecutor } from './types';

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
  created_at: string | Date;
  updated_at: string | Date;
  user_name?: string;
}): ReviewRecord {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    rating: row.rating,
    body: row.body,
    moderationStatus: row.moderation_status,
    createdAt:
      typeof row.created_at === 'string' ? row.created_at : row.created_at.toISOString(),
    updatedAt:
      typeof row.updated_at === 'string' ? row.updated_at : row.updated_at.toISOString(),
    ...(row.user_name !== undefined ? { userName: row.user_name } : {}),
  };
}

export async function userHasConfirmedBooking(
  db: PostgresExecutor,
  userId: number,
  eventId: number
): Promise<boolean> {
  const result = await db.query<{ id: number }>(
    `SELECT id FROM bookings
     WHERE user_id = $1 AND event_id = $2 AND status = 'confirmed'
     LIMIT 1`,
    [userId, eventId]
  );
  return Boolean(result.rows[0]);
}

export async function findReviewById(
  db: PostgresExecutor,
  reviewId: number
): Promise<ReviewRecord | undefined> {
  const result = await db.query<{
    id: number;
    user_id: number;
    event_id: number;
    rating: number;
    body: string;
    moderation_status: ReviewModerationStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `SELECT id, user_id, event_id, rating, body, moderation_status, created_at, updated_at
     FROM reviews WHERE id = $1`,
    [reviewId]
  );
  const row = result.rows[0];
  return row ? mapReview(row) : undefined;
}

export async function listApprovedReviewsForEvent(
  db: PostgresExecutor,
  eventId: number
): Promise<ReviewRecord[]> {
  const result = await db.query<{
    id: number;
    user_id: number;
    event_id: number;
    rating: number;
    body: string;
    moderation_status: ReviewModerationStatus;
    created_at: string | Date;
    updated_at: string | Date;
    user_name: string;
  }>(
    `SELECT r.id, r.user_id, r.event_id, r.rating, r.body, r.moderation_status,
            r.created_at, r.updated_at, u.name AS user_name
     FROM reviews r
     INNER JOIN users u ON u.id = r.user_id
     WHERE r.event_id = $1 AND r.moderation_status = 'approved'
     ORDER BY r.created_at DESC, r.id DESC`,
    [eventId]
  );
  return result.rows.map(mapReview);
}

export async function createReview(
  db: PostgresExecutor,
  input: {
    userId: number;
    eventId: number;
    rating: number;
    body: string;
  }
): Promise<ReviewRecord> {
  const result = await db.query<{
    id: number;
    user_id: number;
    event_id: number;
    rating: number;
    body: string;
    moderation_status: ReviewModerationStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `INSERT INTO reviews (user_id, event_id, rating, body, moderation_status)
     VALUES ($1, $2, $3, $4, 'pending')
     RETURNING id, user_id, event_id, rating, body, moderation_status, created_at, updated_at`,
    [input.userId, input.eventId, input.rating, input.body]
  );
  return mapReview(result.rows[0]);
}

export async function updateReview(
  db: PostgresExecutor,
  reviewId: number,
  input: { rating: number; body: string }
): Promise<ReviewRecord | undefined> {
  const result = await db.query<{
    id: number;
    user_id: number;
    event_id: number;
    rating: number;
    body: string;
    moderation_status: ReviewModerationStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `UPDATE reviews
     SET rating = $1, body = $2, updated_at = NOW()
     WHERE id = $3
     RETURNING id, user_id, event_id, rating, body, moderation_status, created_at, updated_at`,
    [input.rating, input.body, reviewId]
  );
  const row = result.rows[0];
  return row ? mapReview(row) : undefined;
}

export async function deleteReview(db: PostgresExecutor, reviewId: number): Promise<boolean> {
  const result = await db.query(`DELETE FROM reviews WHERE id = $1`, [reviewId]);
  return (result.rowCount ?? 0) > 0;
}

export async function moderateReview(
  db: PostgresExecutor,
  reviewId: number,
  moderationStatus: ReviewModerationStatus
): Promise<ReviewRecord | undefined> {
  const result = await db.query<{
    id: number;
    user_id: number;
    event_id: number;
    rating: number;
    body: string;
    moderation_status: ReviewModerationStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `UPDATE reviews
     SET moderation_status = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, user_id, event_id, rating, body, moderation_status, created_at, updated_at`,
    [moderationStatus, reviewId]
  );
  const row = result.rows[0];
  return row ? mapReview(row) : undefined;
}

export async function eventExists(db: PostgresExecutor, eventId: number): Promise<boolean> {
  const result = await db.query<{ id: number }>(`SELECT id FROM events WHERE id = $1`, [
    eventId,
  ]);
  return Boolean(result.rows[0]);
}
