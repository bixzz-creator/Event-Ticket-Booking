import { getDatabase } from './database';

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

interface EventDbRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  event_date_time: string;
  ticket_price: number;
  available_seats: number;
  seating_mode?: string;
  cover_image_url?: string | null;
}

const EVENT_COLUMNS =
  'id, event_code, name, venue, category, event_date_time, ticket_price, available_seats, seating_mode, cover_image_url';

function mapEventRow(row: EventDbRow): EventRecord {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    eventDateTime: row.event_date_time,
    ticketPrice: row.ticket_price,
    availableSeats: row.available_seats,
    seatingMode: row.seating_mode === 'reserved' ? 'reserved' : 'ga',
    coverImageUrl: row.cover_image_url?.trim() || null,
  };
}

export function findEventById(id: number): EventRecord | undefined {
  const db = getDatabase();
  const row = db
    .prepare(`SELECT ${EVENT_COLUMNS} FROM events WHERE id = ?`)
    .get(id) as EventDbRow | undefined;

  return row ? mapEventRow(row) : undefined;
}

export function findEventByCode(eventCode: string): EventRecord | undefined {
  const db = getDatabase();
  const row = db
    .prepare(`SELECT ${EVENT_COLUMNS} FROM events WHERE event_code = ?`)
    .get(eventCode) as EventDbRow | undefined;

  return row ? mapEventRow(row) : undefined;
}

export function listUpcomingEvents(nowUtcIso: string): EventRecord[] {
  return searchUpcomingEvents(nowUtcIso, {});
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function searchUpcomingEvents(
  nowUtcIso: string,
  filters: EventSearchFilters
): EventRecord[] {
  const db = getDatabase();
  const conditions: string[] = ['event_date_time > ?'];
  const params: Array<string | number> = [nowUtcIso];

  if (filters.name) {
    conditions.push(`LOWER(name) LIKE LOWER(?) ESCAPE '\\'`);
    params.push(`%${escapeLikePattern(filters.name)}%`);
  }

  if (filters.venue) {
    conditions.push(`LOWER(venue) LIKE LOWER(?) ESCAPE '\\'`);
    params.push(`%${escapeLikePattern(filters.venue)}%`);
  }

  if (filters.category) {
    conditions.push('LOWER(category) = LOWER(?)');
    params.push(filters.category);
  }

  if (filters.startDate) {
    conditions.push('event_date_time >= ?');
    params.push(filters.startDate);
  }

  if (filters.endDate) {
    conditions.push('event_date_time <= ?');
    params.push(filters.endDate);
  }

  if (filters.minPrice !== undefined) {
    conditions.push('ticket_price >= ?');
    params.push(filters.minPrice);
  }

  if (filters.maxPrice !== undefined) {
    conditions.push('ticket_price <= ?');
    params.push(filters.maxPrice);
  }

  const sql = `SELECT ${EVENT_COLUMNS} FROM events WHERE ${conditions.join(' AND ')} ORDER BY event_date_time ASC`;
  const rows = db.prepare(sql).all(...params) as EventDbRow[];

  return rows.map(mapEventRow);
}

export function createEvent(input: EventInput): EventRecord {
  const db = getDatabase();
  const result = db
    .prepare(
      `INSERT INTO events (event_code, name, venue, category, event_date_time, ticket_price, available_seats)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.eventCode,
      input.name,
      input.venue,
      input.category,
      input.eventDateTime,
      input.ticketPrice,
      input.availableSeats
    );

  return findEventById(Number(result.lastInsertRowid)) as EventRecord;
}

export function updateEvent(id: number, input: EventInput): EventRecord | undefined {
  const db = getDatabase();
  const result = db
    .prepare(
      `UPDATE events
       SET event_code = ?, name = ?, venue = ?, category = ?, event_date_time = ?, ticket_price = ?, available_seats = ?
       WHERE id = ?`
    )
    .run(
      input.eventCode,
      input.name,
      input.venue,
      input.category,
      input.eventDateTime,
      input.ticketPrice,
      input.availableSeats,
      id
    );

  if (result.changes === 0) {
    return undefined;
  }

  return findEventById(id);
}

export function deleteEvent(id: number): boolean {
  const db = getDatabase();
  const result = db.prepare('DELETE FROM events WHERE id = ?').run(id);
  return result.changes > 0;
}

export function addEventSeats(id: number, seatsToAdd: number): EventRecord | undefined {
  const db = getDatabase();
  const result = db
    .prepare(
      `UPDATE events
       SET available_seats = available_seats + ?
       WHERE id = ?`
    )
    .run(seatsToAdd, id);

  if (result.changes === 0) {
    return undefined;
  }

  return findEventById(id);
}
