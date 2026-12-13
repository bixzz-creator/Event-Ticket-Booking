import { getDatabase } from './database';
import { recordRecentlyViewed } from './userActivityRepository';
import type { DiscoveryEventSummary } from '../services/contracts';
import { mapDiscoveryRow, type DiscoveryEventRow } from '../services/discoveryShared';
import {
  buildEventIcs,
  type DetailedEvent,
  type DetailedEventRow,
  mapDetailedEvent,
} from '../services/eventDetailsShared';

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

export function findDetailedEventById(id: number): DetailedEvent | null {
  const row = getDatabase()
    .prepare(`SELECT ${DETAIL_COLUMNS} FROM events e WHERE e.id = ?`)
    .get(id) as DetailedEventRow | undefined;
  return row ? mapDetailedEvent(row) : null;
}

export function listRelatedEvents(
  event: DetailedEvent,
  nowUtcIso: string,
  limit = 4
): DiscoveryEventSummary[] {
  const rows = getDatabase()
    .prepare(
      `SELECT
         e.id, e.event_code, e.name, e.venue, e.city, e.category, e.event_date_time,
         e.ticket_price, e.available_seats, e.cover_image_url, e.is_featured
       FROM events e
       WHERE e.id != ?
         AND e.event_date_time > ?
         AND (e.category = ? OR (? IS NOT NULL AND e.city = ?))
       ORDER BY
         CASE WHEN e.category = ? THEN 0 ELSE 1 END,
         e.event_date_time ASC
       LIMIT ?`
    )
    .all(
      event.id,
      nowUtcIso,
      event.category,
      event.city,
      event.city,
      event.category,
      limit
    ) as DiscoveryEventRow[];

  return rows.map(mapDiscoveryRow);
}

export function getEventDetailsPayload(eventId: number, userId: number, nowUtcIso: string) {
  const event = findDetailedEventById(eventId);
  if (!event) {
    return null;
  }

  recordRecentlyViewed(userId, eventId);
  const related = listRelatedEvents(event, nowUtcIso);
  return {
    event,
    related,
    reviews: null,
  };
}

export function getEventCalendarIcs(eventId: number): string | null {
  const event = findDetailedEventById(eventId);
  if (!event) {
    return null;
  }
  return buildEventIcs(event);
}
