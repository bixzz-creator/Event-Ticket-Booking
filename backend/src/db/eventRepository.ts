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

interface EventDbRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  event_date_time: string;
  ticket_price: number;
  available_seats: number;
}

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
  };
}

export function findEventById(id: number): EventRecord | undefined {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT id, event_code, name, venue, category, event_date_time, ticket_price, available_seats
       FROM events
       WHERE id = ?`
    )
    .get(id) as EventDbRow | undefined;

  return row ? mapEventRow(row) : undefined;
}

export function findEventByCode(eventCode: string): EventRecord | undefined {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT id, event_code, name, venue, category, event_date_time, ticket_price, available_seats
       FROM events
       WHERE event_code = ?`
    )
    .get(eventCode) as EventDbRow | undefined;

  return row ? mapEventRow(row) : undefined;
}

export function listUpcomingEvents(nowUtcIso: string): EventRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, event_code, name, venue, category, event_date_time, ticket_price, available_seats
       FROM events
       WHERE event_date_time > ?
       ORDER BY event_date_time ASC`
    )
    .all(nowUtcIso) as EventDbRow[];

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

  return {
    id: Number(result.lastInsertRowid),
    ...input,
  };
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

  return {
    id,
    ...input,
  };
}

export function deleteEvent(id: number): boolean {
  const db = getDatabase();
  const result = db.prepare('DELETE FROM events WHERE id = ?').run(id);
  return result.changes > 0;
}
