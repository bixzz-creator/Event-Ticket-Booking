import type { DiscoveryEventSummary, EventFaq, EventMetadata, EventPerformer } from './contracts';
import { mapDiscoveryRow, type DiscoveryEventRow } from './discoveryShared';

export interface DetailedEventRow extends DiscoveryEventRow {
  description: string | null;
  gallery_images: string | null;
  organizer_name: string | null;
  organizer_info: string | null;
  performers: string | null;
  duration_minutes: number | null;
  age_restriction: string | null;
  rules: string | null;
  cancellation_policy: string | null;
  accessibility_info: string | null;
  faqs: string | null;
}

export type DetailedEvent = DiscoveryEventSummary & EventMetadata;

function parseJsonArray<T>(raw: string | null, fallback: T[]): T[] {
  if (!raw) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function mapDetailedEvent(row: DetailedEventRow): DetailedEvent {
  const base = mapDiscoveryRow(row);
  return {
    ...base,
    description: row.description,
    coverImageUrl: row.cover_image_url,
    galleryImages: parseJsonArray<string>(row.gallery_images, []),
    organizerName: row.organizer_name,
    organizerInfo: row.organizer_info,
    performers: parseJsonArray<EventPerformer>(row.performers, []),
    durationMinutes: row.duration_minutes,
    ageRestriction: row.age_restriction,
    rules: row.rules,
    cancellationPolicy: row.cancellation_policy,
    accessibilityInfo: row.accessibility_info,
    faqs: parseJsonArray<EventFaq>(row.faqs, []),
  };
}

function formatIcsDate(iso: string): string {
  const date = new Date(iso);
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const min = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${min}${ss}Z`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildEventIcs(event: DetailedEvent): string {
  const start = formatIcsDate(event.eventDateTime);
  const durationMs = (event.durationMinutes ?? 120) * 60 * 1000;
  const end = formatIcsDate(new Date(new Date(event.eventDateTime).getTime() + durationMs).toISOString());
  const location = [event.venue, event.city].filter(Boolean).join(', ');
  const description = event.description ?? `${event.name} on EventHub`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EventHub//Event Details//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:eventhub-${event.id}@eventhub.local`,
    `DTSTAMP:${formatIcsDate(new Date().toISOString())}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(event.name)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
