import type { PostgresExecutor } from './types';
import type { DiscoveryEventSummary } from '../../services/contracts';
import { mapDiscoveryRow, type DiscoveryEventRow } from '../../services/discoveryShared';
import type { PublicHighlights } from '../publicHighlightsRepository';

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

export async function getPublicHighlights(
  db: PostgresExecutor,
  nowUtcIso: string
): Promise<PublicHighlights> {
  const featuredResult = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS}
     FROM events e
     WHERE e.event_date_time > $1
       AND e.is_featured = TRUE
     ORDER BY e.event_date_time ASC
     LIMIT 6`,
    [nowUtcIso]
  );

  const trendingResult = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS},
            COALESCE(SUM(CASE WHEN b.id IS NOT NULL THEN b.ticket_count ELSE 0 END), 0) AS popularity_score
     FROM events e
     LEFT JOIN bookings b
       ON b.event_id = e.id
      AND b.status = 'confirmed'
     WHERE e.event_date_time > $1
     GROUP BY e.id
     ORDER BY popularity_score DESC, e.event_date_time ASC
     LIMIT 6`,
    [nowUtcIso]
  );

  const upcomingResult = await db.query<DiscoveryEventRow>(
    `SELECT ${DISCOVERY_COLUMNS}
     FROM events e
     WHERE e.event_date_time > $1
     ORDER BY e.event_date_time ASC
     LIMIT 6`,
    [nowUtcIso]
  );

  const categoriesResult = await db.query<{ category: string }>(
    `SELECT DISTINCT category
     FROM events
     WHERE event_date_time > $1
     ORDER BY category ASC`,
    [nowUtcIso]
  );

  const citiesResult = await db.query<{ city: string }>(
    `SELECT DISTINCT city
     FROM events
     WHERE event_date_time > $1
       AND city IS NOT NULL
       AND TRIM(city) != ''
     ORDER BY city ASC`,
    [nowUtcIso]
  );

  return {
    featured: featuredResult.rows.map(mapDiscoveryRow),
    trending: trendingResult.rows.map(mapDiscoveryRow),
    upcoming: upcomingResult.rows.map(mapDiscoveryRow),
    categories: categoriesResult.rows.map((row) => row.category),
    cities: citiesResult.rows.map((row) => row.city),
  };
}
