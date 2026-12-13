import type { PostgresExecutor } from './types';
import type { DiscoveryEventSummary } from '../../services/contracts';
import { type DiscoveryEventRow, mapDiscoveryRow } from '../../services/discoveryShared';
import type { SearchHistoryItem } from '../userActivityRepository';

const DISCOVERY_COLUMNS = `
  e.id,
  e.event_code,
  e.name,
  e.venue,
  e.city,
  e.category,
  e.event_date_time,
  e.ticket_price,
  e.available_seats,
  e.cover_image_url,
  e.is_featured
`;

export async function listWishlist(
  db: PostgresExecutor,
  userId: number
): Promise<DiscoveryEventSummary[]> {
  const result = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS}
     FROM wishlists w
     INNER JOIN events e ON e.id = w.event_id
     WHERE w.user_id = $1
     ORDER BY w.created_at DESC`,
    [userId]
  );
  return result.rows.map(mapDiscoveryRow);
}

export async function addToWishlist(
  db: PostgresExecutor,
  userId: number,
  eventId: number
): Promise<boolean> {
  const event = await db.query(`SELECT id FROM events WHERE id = $1`, [eventId]);
  if (!event.rows[0]) {
    return false;
  }

  await db.query(
    `INSERT INTO wishlists (user_id, event_id)
     VALUES ($1, $2)
     ON CONFLICT (user_id, event_id) DO NOTHING`,
    [userId, eventId]
  );
  return true;
}

export async function removeFromWishlist(
  db: PostgresExecutor,
  userId: number,
  eventId: number
): Promise<boolean> {
  const result = await db.query(
    `DELETE FROM wishlists WHERE user_id = $1 AND event_id = $2`,
    [userId, eventId]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listRecentlyViewed(
  db: PostgresExecutor,
  userId: number,
  limit = 20
): Promise<DiscoveryEventSummary[]> {
  const result = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS}
     FROM recently_viewed_events r
     INNER JOIN events e ON e.id = r.event_id
     WHERE r.user_id = $1
     ORDER BY r.viewed_at DESC
     LIMIT $2`,
    [userId, limit]
  );
  return result.rows.map(mapDiscoveryRow);
}

export async function recordRecentlyViewed(
  db: PostgresExecutor,
  userId: number,
  eventId: number
): Promise<boolean> {
  const event = await db.query(`SELECT id FROM events WHERE id = $1`, [eventId]);
  if (!event.rows[0]) {
    return false;
  }

  await db.query(
    `INSERT INTO recently_viewed_events (user_id, event_id, viewed_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (user_id, event_id) DO UPDATE SET viewed_at = NOW()`,
    [userId, eventId]
  );
  return true;
}

export async function listSearchHistory(
  db: PostgresExecutor,
  userId: number,
  limit = 20
): Promise<SearchHistoryItem[]> {
  const result = await db.query<{ id: number; query: string; searched_at: string }>(
    `SELECT id, query, searched_at
     FROM search_history
     WHERE user_id = $1
     ORDER BY searched_at DESC
     LIMIT $2`,
    [userId, limit]
  );

  return result.rows.map((row) => ({
    id: row.id,
    query: row.query,
    searchedAt: row.searched_at,
  }));
}

export async function addSearchHistory(
  db: PostgresExecutor,
  userId: number,
  query: string
): Promise<SearchHistoryItem> {
  const result = await db.query<{ id: number; query: string; searched_at: string }>(
    `INSERT INTO search_history (user_id, query)
     VALUES ($1, $2)
     RETURNING id, query, searched_at`,
    [userId, query.trim()]
  );
  const row = result.rows[0];
  return {
    id: row.id,
    query: row.query,
    searchedAt: row.searched_at,
  };
}

export async function clearSearchHistory(
  db: PostgresExecutor,
  userId: number
): Promise<number> {
  const result = await db.query(`DELETE FROM search_history WHERE user_id = $1`, [userId]);
  return result.rowCount ?? 0;
}
