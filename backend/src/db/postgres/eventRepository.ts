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

interface EventRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  event_date_time: string;
  ticket_price: string | number;
  available_seats: number;
}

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
  };
}

export async function createEvent(db: PostgresExecutor, input: EventInput): Promise<EventRecord> {
  const result = await db.query<EventRow>(
    `INSERT INTO events (
       event_code, name, venue, category, event_date_time, ticket_price, available_seats
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, event_code, name, venue, category, event_date_time, ticket_price, available_seats`,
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
    `SELECT id, event_code, name, venue, category, event_date_time, ticket_price, available_seats
     FROM events
     WHERE id = $1`,
    [id]
  );

  const row = result.rows[0];
  return row ? mapEvent(row) : undefined;
}
