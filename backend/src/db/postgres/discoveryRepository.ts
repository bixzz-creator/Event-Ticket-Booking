import type { PostgresExecutor } from './types';
import type { DiscoveryEventSummary, PaginatedResult } from '../../services/contracts';
import {
  buildPaginatedResult,
  type BrowseFilters,
  type DiscoveryEventRow,
  type DiscoveryFeeds,
  mapDiscoveryRow,
  normalizeBrowseFilters,
} from '../../services/discoveryShared';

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

async function listFeatured(
  db: PostgresExecutor,
  nowUtcIso: string,
  limit: number
): Promise<DiscoveryEventSummary[]> {
  const result = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS}
     FROM events e
     WHERE e.event_date_time > $1
       AND e.is_featured = TRUE
     ORDER BY e.event_date_time ASC
     LIMIT $2`,
    [nowUtcIso, limit]
  );
  return mapRows(result.rows);
}

async function listByBookingPopularity(
  db: PostgresExecutor,
  nowUtcIso: string,
  limit: number,
  sinceIso?: string
): Promise<DiscoveryEventSummary[]> {
  const params: Array<string | number> = [];
  let sql = `
    SELECT ${DISCOVERY_COLUMNS},
           COALESCE(SUM(CASE WHEN b.id IS NOT NULL THEN b.ticket_count ELSE 0 END), 0) AS popularity_score
    FROM events e
    LEFT JOIN bookings b
      ON b.event_id = e.id
     AND b.status = 'confirmed'`;

  if (sinceIso) {
    params.push(sinceIso);
    sql += ` AND b.booking_date >= $${params.length}`;
  }

  params.push(nowUtcIso);
  sql += ` WHERE e.event_date_time > $${params.length}`;
  params.push(limit);
  sql += `
    GROUP BY e.id
    ORDER BY popularity_score DESC, e.event_date_time ASC
    LIMIT $${params.length}`;

  const result = await db.query<DiscoveryEventRow>(sql, params);
  return mapRows(result.rows);
}

async function listUpcoming(
  db: PostgresExecutor,
  nowUtcIso: string,
  limit: number
): Promise<DiscoveryEventSummary[]> {
  const result = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS}
     FROM events e
     WHERE e.event_date_time > $1
     ORDER BY e.event_date_time ASC
     LIMIT $2`,
    [nowUtcIso, limit]
  );
  return mapRows(result.rows);
}

async function listFree(
  db: PostgresExecutor,
  nowUtcIso: string,
  limit: number
): Promise<DiscoveryEventSummary[]> {
  const result = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS}
     FROM events e
     WHERE e.event_date_time > $1
       AND e.ticket_price = 0
     ORDER BY e.event_date_time ASC
     LIMIT $2`,
    [nowUtcIso, limit]
  );
  return mapRows(result.rows);
}

async function listRecommended(
  db: PostgresExecutor,
  userId: number,
  nowUtcIso: string,
  limit: number
): Promise<DiscoveryEventSummary[]> {
  const preference = await db.query<{ category: string; city: string | null }>(
    `SELECT e.category, e.city
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1 AND b.status = 'confirmed'
     ORDER BY b.booking_date DESC
     LIMIT 1`,
    [userId]
  );

  const preferred = preference.rows[0];
  if (!preferred) {
    const featured = await listFeatured(db, nowUtcIso, Math.ceil(limit / 2));
    const upcoming = await listUpcoming(db, nowUtcIso, limit);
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

  const result = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS}
     FROM events e
     WHERE e.event_date_time > $1
       AND (e.category = $2 OR ($3::text IS NOT NULL AND e.city = $3))
     ORDER BY
       CASE WHEN e.category = $2 THEN 0 ELSE 1 END,
       e.event_date_time ASC
     LIMIT $4`,
    [nowUtcIso, preferred.category, preferred.city, limit]
  );

  const recommended = mapRows(result.rows);
  if (recommended.length >= limit) {
    return recommended;
  }

  const fallback = await listUpcoming(db, nowUtcIso, limit);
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

export async function getDiscoveryFeeds(
  db: PostgresExecutor,
  userId: number,
  nowUtcIso: string
): Promise<DiscoveryFeeds> {
  const trendingSince = new Date(
    new Date(nowUtcIso).getTime() - 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  const [featured, trending, popular, upcoming, recommended, free] = await Promise.all([
    listFeatured(db, nowUtcIso, 8),
    listByBookingPopularity(db, nowUtcIso, 8, trendingSince),
    listByBookingPopularity(db, nowUtcIso, 8),
    listUpcoming(db, nowUtcIso, 8),
    listRecommended(db, userId, nowUtcIso, 8),
    listFree(db, nowUtcIso, 8),
  ]);

  return { featured, trending, popular, upcoming, recommended, free };
}

export async function browseEvents(
  db: PostgresExecutor,
  nowUtcIso: string,
  filters: BrowseFilters
): Promise<PaginatedResult<DiscoveryEventSummary>> {
  const normalized = normalizeBrowseFilters(filters);
  const conditions: string[] = ['e.event_date_time > $1'];
  const params: Array<string | number> = [nowUtcIso];

  if (normalized.city) {
    params.push(normalized.city.trim());
    conditions.push(`LOWER(e.city) = LOWER($${params.length})`);
  }
  if (normalized.category) {
    params.push(normalized.category.trim());
    conditions.push(`LOWER(e.category) = LOWER($${params.length})`);
  }
  if (normalized.q) {
    const like = `%${normalized.q.trim()}%`;
    params.push(like);
    const nameIdx = params.length;
    params.push(like);
    const venueIdx = params.length;
    conditions.push(`(LOWER(e.name) LIKE LOWER($${nameIdx}) OR LOWER(e.venue) LIKE LOWER($${venueIdx}))`);
  }
  if (typeof normalized.minPrice === 'number') {
    params.push(normalized.minPrice);
    conditions.push(`e.ticket_price >= $${params.length}`);
  }
  if (typeof normalized.maxPrice === 'number') {
    params.push(normalized.maxPrice);
    conditions.push(`e.ticket_price <= $${params.length}`);
  }
  if (normalized.freeOnly) {
    conditions.push(`e.ticket_price = 0`);
  }

  const whereSql = conditions.join(' AND ');
  const totalResult = await db.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM events e WHERE ${whereSql}`,
    params
  );
  const total = Number(totalResult.rows[0]?.total ?? 0);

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
      orderSql = `COALESCE((
        SELECT SUM(b.ticket_count) FROM bookings b
        WHERE b.event_id = e.id AND b.status = 'confirmed'
      ), 0) DESC, e.event_date_time ASC`;
      break;
    default:
      orderSql = 'e.event_date_time ASC';
  }

  const offset = (normalized.page! - 1) * normalized.pageSize!;
  params.push(normalized.pageSize!);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const result = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS}
     FROM events e
     WHERE ${whereSql}
     ORDER BY ${orderSql}
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

  return buildPaginatedResult(
    mapRows(result.rows),
    total,
    normalized.page!,
    normalized.pageSize!
  );
}

export async function listDiscoveryCities(
  db: PostgresExecutor,
  nowUtcIso: string
): Promise<string[]> {
  const result = await db.query<{ city: string }>(
    `SELECT DISTINCT city
     FROM events
     WHERE event_date_time > $1
       AND city IS NOT NULL
       AND TRIM(city) != ''
     ORDER BY city ASC`,
    [nowUtcIso]
  );
  return result.rows.map((row) => row.city);
}

export async function listSearchSuggestions(
  db: PostgresExecutor,
  nowUtcIso: string,
  query: string,
  limit = 8
): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const result = await db.query<{ name: string }>(
    `SELECT DISTINCT name
     FROM events
     WHERE event_date_time > $1
       AND LOWER(name) LIKE LOWER($2)
     ORDER BY event_date_time ASC
     LIMIT $3`,
    [nowUtcIso, `%${trimmed}%`, limit]
  );
  return result.rows.map((row) => row.name);
}
