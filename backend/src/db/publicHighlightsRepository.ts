import { getDatabase } from './database';
import type { DiscoveryEventSummary } from '../services/contracts';
import { mapDiscoveryRow, type DiscoveryEventRow } from '../services/discoveryShared';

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

export interface PublicHighlights {
  featured: DiscoveryEventSummary[];
  trending: DiscoveryEventSummary[];
  upcoming: DiscoveryEventSummary[];
  categories: string[];
  cities: string[];
}

export function getPublicHighlights(nowUtcIso: string): PublicHighlights {
  const db = getDatabase();

  const featured = (
    db
      .prepare(
        `SELECT ${DISCOVERY_COLUMNS}
         FROM events e
         WHERE e.event_date_time > ?
           AND e.is_featured = 1
         ORDER BY e.event_date_time ASC
         LIMIT 6`
      )
      .all(nowUtcIso) as DiscoveryEventRow[]
  ).map(mapDiscoveryRow);

  const trending = (
    db
      .prepare(
        `SELECT ${DISCOVERY_COLUMNS},
                COALESCE(SUM(CASE WHEN b.id IS NOT NULL THEN b.ticket_count ELSE 0 END), 0) AS popularity_score
         FROM events e
         LEFT JOIN bookings b
           ON b.event_id = e.id
          AND b.status = 'confirmed'
         WHERE e.event_date_time > ?
         GROUP BY e.id
         ORDER BY popularity_score DESC, e.event_date_time ASC
         LIMIT 6`
      )
      .all(nowUtcIso) as DiscoveryEventRow[]
  ).map(mapDiscoveryRow);

  const upcoming = (
    db
      .prepare(
        `SELECT ${DISCOVERY_COLUMNS}
         FROM events e
         WHERE e.event_date_time > ?
         ORDER BY e.event_date_time ASC
         LIMIT 6`
      )
      .all(nowUtcIso) as DiscoveryEventRow[]
  ).map(mapDiscoveryRow);

  const categories = (
    db
      .prepare(
        `SELECT DISTINCT category
         FROM events
         WHERE event_date_time > ?
         ORDER BY category ASC`
      )
      .all(nowUtcIso) as Array<{ category: string }>
  ).map((row) => row.category);

  const cities = (
    db
      .prepare(
        `SELECT DISTINCT city
         FROM events
         WHERE event_date_time > ?
           AND city IS NOT NULL
           AND TRIM(city) != ''
         ORDER BY city ASC`
      )
      .all(nowUtcIso) as Array<{ city: string }>
  ).map((row) => row.city);

  return { featured, trending, upcoming, categories, cities };
}
