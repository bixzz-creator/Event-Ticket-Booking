import { toMoneyNumber } from './money';
import type { PostgresExecutor } from './types';

export interface EventRecord {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
  seatingMode: 'ga' | 'reserved';
  coverImageUrl: string | null;
}

export interface EventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
}

interface EventRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  event_date_time: string;
  ticket_price: string | number;
  available_seats: number;
  seating_mode?: string;
  cover_image_url?: string | null;
}

const EVENT_COLUMNS =
  'id, event_code, name, venue, category, event_date_time, ticket_price, available_seats, seating_mode, cover_image_url';

function mapEvent(row: EventRow): EventRecord {
  return {
    id: row.id,
    eventCode: String(row.event_code),
    name: row.name,
    venue: row.venue,
    category: row.category,
    eventDateTime: row.event_date_time,
    ticketPrice: toMoneyNumber(row.ticket_price),
    availableSeats: row.available_seats,
    seatingMode: row.seating_mode === 'reserved' ? 'reserved' : 'ga',
    coverImageUrl: row.cover_image_url?.trim() || null,
  };
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function createEvent(db: PostgresExecutor, input: EventInput): Promise<EventRecord> {
  const result = await db.query<EventRow>(
    `INSERT INTO events (
       event_code, name, venue, category, event_date_time, ticket_price, available_seats
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${EVENT_COLUMNS}`,
    [
      input.eventCode,
      input.name,
      input.venue,
      input.category,
      input.eventDateTime,
      input.ticketPrice,
      input.availableSeats,
    ]
  );

  return mapEvent(result.rows[0]);
}

export async function findEventById(
  db: PostgresExecutor,
  id: number
): Promise<EventRecord | undefined> {
  const result = await db.query<EventRow>(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     WHERE id = $1`,
    [id]
  );

  const row = result.rows[0];
  return row ? mapEvent(row) : undefined;
}

export async function findEventByCode(
  db: PostgresExecutor,
  eventCode: string
): Promise<EventRecord | undefined> {
  const result = await db.query<EventRow>(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     WHERE event_code = $1`,
    [eventCode]
  );

  const row = result.rows[0];
  return row ? mapEvent(row) : undefined;
}

export async function listUpcomingEvents(
  db: PostgresExecutor,
  nowUtcIso: string
): Promise<EventRecord[]> {
  return searchUpcomingEvents(db, nowUtcIso, {});
}

export async function searchUpcomingEvents(
  db: PostgresExecutor,
  nowUtcIso: string,
  filters: EventSearchFilters
): Promise<EventRecord[]> {
  const conditions: string[] = ['event_date_time > $1'];
  const params: Array<string | number> = [nowUtcIso];

  if (filters.name) {
    params.push(`%${escapeLikePattern(filters.name)}%`);
    conditions.push(`LOWER(name) LIKE LOWER($${params.length}) ESCAPE '\\'`);
  }

  if (filters.venue) {
    params.push(`%${escapeLikePattern(filters.venue)}%`);
    conditions.push(`LOWER(venue) LIKE LOWER($${params.length}) ESCAPE '\\'`);
  }

  if (filters.category) {
    params.push(filters.category);
    conditions.push(`LOWER(category) = LOWER($${params.length})`);
  }

  if (filters.startDate) {
    params.push(filters.startDate);
    conditions.push(`event_date_time >= $${params.length}`);
  }

  if (filters.endDate) {
    params.push(filters.endDate);
    conditions.push(`event_date_time <= $${params.length}`);
  }

  if (filters.minPrice !== undefined) {
    params.push(filters.minPrice);
    conditions.push(`ticket_price >= $${params.length}`);
  }

  if (filters.maxPrice !== undefined) {
    params.push(filters.maxPrice);
    conditions.push(`ticket_price <= $${params.length}`);
  }

  const sql = `SELECT ${EVENT_COLUMNS}
               FROM events
               WHERE ${conditions.join(' AND ')}
               ORDER BY event_date_time ASC`;
  const result = await db.query<EventRow>(sql, params);
  return result.rows.map(mapEvent);
}

export async function updateEvent(
  db: PostgresExecutor,
  id: number,
  input: EventInput
): Promise<EventRecord | undefined> {
  const result = await db.query<EventRow>(
    `UPDATE events
     SET event_code = $1,
         name = $2,
         venue = $3,
         category = $4,
         event_date_time = $5,
         ticket_price = $6,
         available_seats = $7
     WHERE id = $8
     RETURNING ${EVENT_COLUMNS}`,
    [
      input.eventCode,
      input.name,
      input.venue,
      input.category,
      input.eventDateTime,
      input.ticketPrice,
      input.availableSeats,
      id,
    ]
  );

  const row = result.rows[0];
  return row ? mapEvent(row) : undefined;
}

export async function deleteEvent(db: PostgresExecutor, id: number): Promise<boolean> {
  const result = await db.query(`DELETE FROM events WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}

export async function addEventSeats(
  db: PostgresExecutor,
  id: number,
  seatsToAdd: number
): Promise<EventRecord | undefined> {
  const result = await db.query<EventRow>(
    `UPDATE events
     SET available_seats = available_seats + $1
     WHERE id = $2
     RETURNING ${EVENT_COLUMNS}`,
    [seatsToAdd, id]
  );

  const row = result.rows[0];
  return row ? mapEvent(row) : undefined;
}
