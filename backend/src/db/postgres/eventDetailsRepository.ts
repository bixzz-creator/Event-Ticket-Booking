import type { PostgresExecutor } from './types';
import { recordRecentlyViewed } from './userActivityRepository';
import type { DiscoveryEventSummary } from '../../services/contracts';
import { mapDiscoveryRow, type DiscoveryEventRow } from '../../services/discoveryShared';
import {
  buildEventIcs,
  type DetailedEvent,
  type DetailedEventRow,
  mapDetailedEvent,
} from '../../services/eventDetailsShared';

const DETAIL_COLUMNS = `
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
  e.seating_mode,
  e.description,
  e.gallery_images,
  e.organizer_name,
  e.organizer_info,
  e.performers,
  e.duration_minutes,
  e.age_restriction,
  e.rules,
  e.cancellation_policy,
  e.accessibility_info,
  e.faqs
`;

export async function findDetailedEventById(
  db: PostgresExecutor,
  id: number
): Promise<DetailedEvent | null> {
  const result = await db.query<DetailedEventRow>(
    `SELECT ${DETAIL_COLUMNS} FROM events e WHERE e.id = $1`,
    [id]
  );
  const row = result.rows[0];
  return row ? mapDetailedEvent(row) : null;
}

export async function listRelatedEvents(
  db: PostgresExecutor,
  event: DetailedEvent,
  nowUtcIso: string,
  limit = 4
): Promise<DiscoveryEventSummary[]> {
  const result = await db.query<DiscoveryEventRow>(
    `SELECT
       e.id, e.event_code, e.name, e.venue, e.city, e.category, e.event_date_time,
       e.ticket_price, e.available_seats, e.cover_image_url, e.is_featured, e.seating_mode
     FROM events e
     WHERE e.id != $1
       AND e.event_date_time > $2
       AND (e.category = $3 OR ($4::text IS NOT NULL AND e.city = $4))
     ORDER BY
       CASE WHEN e.category = $3 THEN 0 ELSE 1 END,
       e.event_date_time ASC
     LIMIT $5`,
    [event.id, nowUtcIso, event.category, event.city, limit]
  );
  return result.rows.map(mapDiscoveryRow);
}

export async function getEventDetailsPayload(
  db: PostgresExecutor,
  eventId: number,
  userId: number,
  nowUtcIso: string
) {
  const event = await findDetailedEventById(db, eventId);
  if (!event) {
    return null;
  }

  await recordRecentlyViewed(db, userId, eventId);
  const related = await listRelatedEvents(db, event, nowUtcIso);
  return {
    event,
    related,
    reviews: null,
  };
}

export async function getEventCalendarIcs(
  db: PostgresExecutor,
  eventId: number
): Promise<string | null> {
  const event = await findDetailedEventById(db, eventId);
  if (!event) {
    return null;
  }
  return buildEventIcs(event);
}
