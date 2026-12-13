import { getDatabase } from './database';
import type { DiscoveryEventSummary, PaginatedResult } from '../services/contracts';
import {
  buildPaginatedResult,
  type BrowseFilters,
  type DiscoveryFeeds,
  type DiscoveryEventRow,
  mapDiscoveryRow,
  normalizeBrowseFilters,
} from '../services/discoveryShared';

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
  e.is_featured,
  e.seating_mode
`;

function mapRows(rows: DiscoveryEventRow[]): DiscoveryEventSummary[] {
  return rows.map(mapDiscoveryRow);
}

function listFeatured(nowUtcIso: string, limit: number): DiscoveryEventSummary[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT ${DISCOVERY_COLUMNS}
       FROM events e
       WHERE e.event_date_time > ?
         AND e.is_featured = 1
       ORDER BY e.event_date_time ASC
       LIMIT ?`
    )
    .all(nowUtcIso, limit) as DiscoveryEventRow[];
  return mapRows(rows);
}

function listByBookingPopularity(
  nowUtcIso: string,
  limit: number,
  sinceIso?: string
): DiscoveryEventSummary[] {
  const db = getDatabase();
  const params: Array<string | number> = [];
  let sql = `
    SELECT ${DISCOVERY_COLUMNS},
           COALESCE(SUM(CASE WHEN b.id IS NOT NULL THEN b.ticket_count ELSE 0 END), 0) AS popularity_score
    FROM events e
    LEFT JOIN bookings b
      ON b.event_id = e.id
     AND b.status = 'confirmed'`;
  if (sinceIso) {
    sql += ` AND b.booking_date >= ?`;
    params.push(sinceIso);
  }
  sql += `
    WHERE e.event_date_time > ?
    GROUP BY e.id
    ORDER BY popularity_score DESC, e.event_date_time ASC
    LIMIT ?`;
  params.push(nowUtcIso, limit);

  const rows = db.prepare(sql).all(...params) as DiscoveryEventRow[];
  return mapRows(rows);
}

function listUpcoming(nowUtcIso: string, limit: number): DiscoveryEventSummary[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT ${DISCOVERY_COLUMNS}
       FROM events e
       WHERE e.event_date_time > ?
       ORDER BY e.event_date_time ASC
       LIMIT ?`
    )
    .all(nowUtcIso, limit) as DiscoveryEventRow[];
  return mapRows(rows);
}

function listFree(nowUtcIso: string, limit: number): DiscoveryEventSummary[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT ${DISCOVERY_COLUMNS}
       FROM events e
       WHERE e.event_date_time > ?
         AND e.ticket_price = 0
       ORDER BY e.event_date_time ASC
       LIMIT ?`
    )
    .all(nowUtcIso, limit) as DiscoveryEventRow[];
  return mapRows(rows);
}

function listRecommended(userId: number, nowUtcIso: string, limit: number): DiscoveryEventSummary[] {
  const db = getDatabase();
  const preference = db
    .prepare(
      `SELECT e.category, e.city
       FROM bookings b
       INNER JOIN events e ON e.id = b.event_id
       WHERE b.user_id = ? AND b.status = 'confirmed'
       ORDER BY b.booking_date DESC
       LIMIT 1`
    )
    .get(userId) as { category: string; city: string | null } | undefined;

  if (!preference) {
    const featured = listFeatured(nowUtcIso, Math.ceil(limit / 2));
    const upcoming = listUpcoming(nowUtcIso, limit);
    const merged = [...featured];
    for (const event of upcoming) {
      if (!merged.some((item) => item.id === event.id)) {
        merged.push(event);
      }
      if (merged.length >= limit) {
        break;
      }
    }
    return merged.slice(0, limit);
  }

  const rows = db
    .prepare(
      `SELECT ${DISCOVERY_COLUMNS}
       FROM events e
       WHERE e.event_date_time > ?
         AND (e.category = ? OR (? IS NOT NULL AND e.city = ?))
       ORDER BY
         CASE WHEN e.category = ? THEN 0 ELSE 1 END,
         e.event_date_time ASC
       LIMIT ?`
    )
    .all(
      nowUtcIso,
      preference.category,
      preference.city,
      preference.city,
      preference.category,
      limit
    ) as DiscoveryEventRow[];

  const recommended = mapRows(rows);
  if (recommended.length >= limit) {
    return recommended;
  }

  const fallback = listUpcoming(nowUtcIso, limit);
  for (const event of fallback) {
    if (!recommended.some((item) => item.id === event.id)) {
      recommended.push(event);
    }
    if (recommended.length >= limit) {
      break;
    }
  }
  return recommended.slice(0, limit);
}

export function getDiscoveryFeeds(userId: number, nowUtcIso: string): DiscoveryFeeds {
  const trendingSince = new Date(
    new Date(nowUtcIso).getTime() - 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  return {
    featured: listFeatured(nowUtcIso, 8),
    trending: listByBookingPopularity(nowUtcIso, 8, trendingSince),
    popular: listByBookingPopularity(nowUtcIso, 8),
    upcoming: listUpcoming(nowUtcIso, 8),
    recommended: listRecommended(userId, nowUtcIso, 8),
    free: listFree(nowUtcIso, 8),
  };
}

export function browseEvents(
  nowUtcIso: string,
  filters: BrowseFilters
): PaginatedResult<DiscoveryEventSummary> {
  const normalized = normalizeBrowseFilters(filters);
  const db = getDatabase();
  const conditions: string[] = ['e.event_date_time > ?'];
  const params: Array<string | number> = [nowUtcIso];

  if (normalized.city) {
    conditions.push(`LOWER(e.city) = LOWER(?)`);
    params.push(normalized.city.trim());
  }
  if (normalized.category) {
    conditions.push(`LOWER(e.category) = LOWER(?)`);
    params.push(normalized.category.trim());
  }
  if (normalized.q) {
    conditions.push(`(LOWER(e.name) LIKE LOWER(?) OR LOWER(e.venue) LIKE LOWER(?))`);
    const like = `%${normalized.q.trim()}%`;
    params.push(like, like);
  }
  if (typeof normalized.minPrice === 'number') {
    conditions.push(`e.ticket_price >= ?`);
    params.push(normalized.minPrice);
  }
  if (typeof normalized.maxPrice === 'number') {
    conditions.push(`e.ticket_price <= ?`);
    params.push(normalized.maxPrice);
  }
  if (normalized.freeOnly) {
    conditions.push(`e.ticket_price = 0`);
  }

  const whereSql = conditions.join(' AND ');

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM events e WHERE ${whereSql}`)
    .get(...params) as { total: number };
  const total = Number(totalRow.total);

  let orderSql = 'e.event_date_time ASC';
  switch (normalized.sort) {
    case 'price_asc':
      orderSql = 'e.ticket_price ASC, e.event_date_time ASC';
      break;
    case 'price_desc':
      orderSql = 'e.ticket_price DESC, e.event_date_time ASC';
      break;
    case 'date_desc':
      orderSql = 'e.event_date_time DESC';
      break;
    case 'popularity':
      orderSql =
        `COALESCE((SELECT SUM(b.ticket_count) FROM bookings b
          WHERE b.event_id = e.id AND b.status = 'confirmed'), 0) DESC,
         e.event_date_time ASC`;
      break;
    default:
      orderSql = 'e.event_date_time ASC';
  }

  const offset = (normalized.page! - 1) * normalized.pageSize!;
  const rows = db
    .prepare(
      `SELECT ${DISCOVERY_COLUMNS}
       FROM events e
       WHERE ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`
    )
    .all(...params, normalized.pageSize!, offset) as DiscoveryEventRow[];

  return buildPaginatedResult(
    mapRows(rows),
    total,
    normalized.page!,
    normalized.pageSize!
  );
}

export function listDiscoveryCities(nowUtcIso: string): string[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT DISTINCT city
       FROM events
       WHERE event_date_time > ?
         AND city IS NOT NULL
         AND TRIM(city) != ''
       ORDER BY city ASC`
    )
    .all(nowUtcIso) as Array<{ city: string }>;
  return rows.map((row) => row.city);
}

export function listSearchSuggestions(nowUtcIso: string, query: string, limit = 8): string[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT DISTINCT name
       FROM events
       WHERE event_date_time > ?
         AND LOWER(name) LIKE LOWER(?)
       ORDER BY event_date_time ASC
       LIMIT ?`
    )
    .all(nowUtcIso, `%${trimmed}%`, limit) as Array<{ name: string }>;
  return rows.map((row) => row.name);
}
