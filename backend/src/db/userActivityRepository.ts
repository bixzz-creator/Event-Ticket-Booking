import { getDatabase } from './database';
import type { DiscoveryEventSummary } from '../services/contracts';
import { type DiscoveryEventRow, mapDiscoveryRow } from '../services/discoveryShared';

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

export interface SearchHistoryItem {
  id: number;
  query: string;
  searchedAt: string;
}

export function listWishlist(userId: number): DiscoveryEventSummary[] {
  const rows = getDatabase()
    .prepare(
      `SELECT ${DISCOVERY_COLUMNS}
       FROM wishlists w
       INNER JOIN events e ON e.id = w.event_id
       WHERE w.user_id = ?
       ORDER BY w.created_at DESC`
    )
    .all(userId) as DiscoveryEventRow[];
  return rows.map(mapDiscoveryRow);
}

export function addToWishlist(userId: number, eventId: number): boolean {
  const db = getDatabase();
  const event = db.prepare(`SELECT id FROM events WHERE id = ?`).get(eventId) as
    | { id: number }
    | undefined;
  if (!event) {
    return false;
  }

  db.prepare(
    `INSERT INTO wishlists (user_id, event_id)
     VALUES (?, ?)
     ON CONFLICT(user_id, event_id) DO NOTHING`
  ).run(userId, eventId);
  return true;
}

export function removeFromWishlist(userId: number, eventId: number): boolean {
  const result = getDatabase()
    .prepare(`DELETE FROM wishlists WHERE user_id = ? AND event_id = ?`)
    .run(userId, eventId);
  return result.changes > 0;
}

export function listRecentlyViewed(userId: number, limit = 20): DiscoveryEventSummary[] {
  const rows = getDatabase()
    .prepare(
      `SELECT ${DISCOVERY_COLUMNS}
       FROM recently_viewed_events r
       INNER JOIN events e ON e.id = r.event_id
       WHERE r.user_id = ?
       ORDER BY r.viewed_at DESC
       LIMIT ?`
    )
    .all(userId, limit) as DiscoveryEventRow[];
  return rows.map(mapDiscoveryRow);
}

export function recordRecentlyViewed(userId: number, eventId: number): boolean {
  const db = getDatabase();
  const event = db.prepare(`SELECT id FROM events WHERE id = ?`).get(eventId) as
    | { id: number }
    | undefined;
  if (!event) {
    return false;
  }

  const viewedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO recently_viewed_events (user_id, event_id, viewed_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, event_id) DO UPDATE SET viewed_at = excluded.viewed_at`
  ).run(userId, eventId, viewedAt);
  return true;
}

export function listSearchHistory(userId: number, limit = 20): SearchHistoryItem[] {
  const rows = getDatabase()
    .prepare(
      `SELECT id, query, searched_at
       FROM search_history
       WHERE user_id = ?
       ORDER BY searched_at DESC
       LIMIT ?`
    )
    .all(userId, limit) as Array<{ id: number; query: string; searched_at: string }>;

  return rows.map((row) => ({
    id: row.id,
    query: row.query,
    searchedAt: row.searched_at,
  }));
}

export function addSearchHistory(userId: number, query: string): SearchHistoryItem {
  const trimmed = query.trim();
  const searchedAt = new Date().toISOString();
  const db = getDatabase();
  const result = db
    .prepare(`INSERT INTO search_history (user_id, query, searched_at) VALUES (?, ?, ?)`)
    .run(userId, trimmed, searchedAt);
  const row = db
    .prepare(`SELECT id, query, searched_at FROM search_history WHERE id = ?`)
    .get(result.lastInsertRowid) as { id: number; query: string; searched_at: string };

  return {
    id: row.id,
    query: row.query,
    searchedAt: row.searched_at,
  };
}

export function clearSearchHistory(userId: number): number {
  const result = getDatabase()
    .prepare(`DELETE FROM search_history WHERE user_id = ?`)
    .run(userId);
  return result.changes;
}
