import { getDatabase } from './database';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingRecord {
  id: number;
  userId: number;
  eventId: number;
  ticketCount: number;
  totalPrice: number;
  bookingDate: string;
  status: BookingStatus;
}

interface BookingDbRow {
  id: number;
  user_id: number;
  event_id: number;
  ticket_count: number;
  total_price: number;
  booking_date: string;
  status: BookingStatus;
}

interface EventBookingRow {
  id: number;
  event_date_time: string;
  ticket_price: number;
  available_seats: number;
}

export type CreateBookingResult =
  | { ok: true; booking: BookingRecord }
  | { ok: false; reason: 'not_found' | 'past_event' | 'insufficient_seats' };

function mapBookingRow(row: BookingDbRow): BookingRecord {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    ticketCount: row.ticket_count,
    totalPrice: row.total_price,
    bookingDate: row.booking_date,
    status: row.status,
  };
}

export function createBookingAtomic(input: {
  userId: number;
  eventId: number;
  ticketCount: number;
  nowUtcIso: string;
}): CreateBookingResult {
  const db = getDatabase();

  const runTransaction = db.transaction((): CreateBookingResult => {
    const event = db
      .prepare('SELECT id, event_date_time, ticket_price, available_seats FROM events WHERE id = ?')
      .get(input.eventId) as EventBookingRow | undefined;

    if (!event) {
      return { ok: false, reason: 'not_found' };
    }

    if (event.event_date_time <= input.nowUtcIso) {
      return { ok: false, reason: 'past_event' };
    }

    const seatUpdate = db
      .prepare(
        `UPDATE events
         SET available_seats = available_seats - ?
         WHERE id = ? AND available_seats >= ?`
      )
      .run(input.ticketCount, input.eventId, input.ticketCount);

    if (seatUpdate.changes === 0) {
      return { ok: false, reason: 'insufficient_seats' };
    }

    const totalPrice = Number((event.ticket_price * input.ticketCount).toFixed(2));

    const insertResult = db
      .prepare(
        `INSERT INTO bookings (user_id, event_id, ticket_count, total_price, booking_date, status)
         VALUES (?, ?, ?, ?, ?, 'confirmed')`
      )
      .run(input.userId, input.eventId, input.ticketCount, totalPrice, input.nowUtcIso);

    return {
      ok: true,
      booking: {
        id: Number(insertResult.lastInsertRowid),
        userId: input.userId,
        eventId: input.eventId,
        ticketCount: input.ticketCount,
        totalPrice,
        bookingDate: input.nowUtcIso,
        status: 'confirmed',
      },
    };
  });

  return runTransaction.immediate();
}

export function listBookingsByUserId(userId: number): BookingRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, user_id, event_id, ticket_count, total_price, booking_date, status
       FROM bookings
       WHERE user_id = ?
       ORDER BY booking_date DESC, id DESC`
    )
    .all(userId) as BookingDbRow[];

  return rows.map(mapBookingRow);
}
