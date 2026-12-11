import type { PostgresExecutor } from './types';
import { withTransaction } from './types';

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

export type CreateBookingResult =
  | { ok: true; booking: BookingRecord }
  | { ok: false; reason: 'not_found' | 'past_event' | 'insufficient_seats' };

export type CancelBookingResult =
  | { ok: true; booking: BookingRecord }
  | { ok: false; reason: 'not_found' | 'forbidden' | 'already_cancelled' | 'event_started' };

interface EventLockRow {
  id: number;
  event_date_time: string;
  ticket_price: string | number;
  available_seats: number;
}

interface BookingRow {
  id: number;
  user_id: number;
  event_id: number;
  ticket_count: number;
  total_price: string | number;
  booking_date: string;
  status: BookingStatus;
}

interface BookingWithEventRow extends BookingRow {
  event_date_time: string;
}

function mapBooking(row: BookingRow): BookingRecord {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    ticketCount: row.ticket_count,
    totalPrice: Number(row.total_price),
    bookingDate: row.booking_date,
    status: row.status,
  };
}

export async function createBookingAtomic(
  db: PostgresExecutor,
  input: {
    userId: number;
    eventId: number;
    ticketCount: number;
    nowUtcIso: string;
  }
): Promise<CreateBookingResult> {
  return withTransaction(db, async (client) => {
    const eventResult = await client.query<EventLockRow>(
      `SELECT id, event_date_time, ticket_price, available_seats
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [input.eventId]
    );

    const event = eventResult.rows[0];
    if (!event) {
      return { ok: false, reason: 'not_found' };
    }

    if (event.event_date_time <= input.nowUtcIso) {
      return { ok: false, reason: 'past_event' };
    }

    // Seat decrement is conditional on capacity and start-time so concurrent
    // bookers cannot oversell or book after the event starts.
    const seatUpdate = await client.query<EventLockRow>(
      `UPDATE events
       SET available_seats = available_seats - $1
       WHERE id = $2
         AND available_seats >= $1
         AND event_date_time > $3
       RETURNING id, event_date_time, ticket_price, available_seats`,
      [input.ticketCount, input.eventId, input.nowUtcIso]
    );

    if (seatUpdate.rowCount === 0) {
      // Re-check under the same lock to distinguish start-time vs capacity races.
      if (event.event_date_time <= input.nowUtcIso) {
        return { ok: false, reason: 'past_event' };
      }
      return { ok: false, reason: 'insufficient_seats' };
    }

    const totalPrice = Number((Number(event.ticket_price) * input.ticketCount).toFixed(2));

    const insertResult = await client.query<BookingRow>(
      `INSERT INTO bookings (user_id, event_id, ticket_count, total_price, booking_date, status)
       VALUES ($1, $2, $3, $4, $5, 'confirmed')
       RETURNING id, user_id, event_id, ticket_count, total_price, booking_date, status`,
      [input.userId, input.eventId, input.ticketCount, totalPrice, input.nowUtcIso]
    );

    return {
      ok: true,
      booking: mapBooking(insertResult.rows[0]),
    };
  });
}

export async function cancelBookingAtomic(
  db: PostgresExecutor,
  input: {
    bookingId: number;
    userId: number;
    nowUtcIso: string;
  }
): Promise<CancelBookingResult> {
  return withTransaction(db, async (client) => {
    const rowResult = await client.query<BookingWithEventRow>(
      `SELECT b.id, b.user_id, b.event_id, b.ticket_count, b.total_price, b.booking_date, b.status,
              e.event_date_time
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.id = $1
       FOR UPDATE OF b`,
      [input.bookingId]
    );

    const row = rowResult.rows[0];
    if (!row) {
      return { ok: false, reason: 'not_found' };
    }

    if (row.user_id !== input.userId) {
      return { ok: false, reason: 'forbidden' };
    }

    if (row.status !== 'confirmed') {
      return { ok: false, reason: 'already_cancelled' };
    }

    if (row.event_date_time <= input.nowUtcIso) {
      return { ok: false, reason: 'event_started' };
    }

    // Conditional update encodes ownership, status, and event start-time so
    // concurrent cancellations cannot double-restore seats or cancel after start.
    const bookingUpdate = await client.query<BookingRow>(
      `UPDATE bookings b
       SET status = 'cancelled'
       WHERE b.id = $1
         AND b.user_id = $2
         AND b.status = 'confirmed'
         AND EXISTS (
           SELECT 1
           FROM events e
           WHERE e.id = b.event_id
             AND e.event_date_time > $3
         )
       RETURNING b.id, b.user_id, b.event_id, b.ticket_count, b.total_price, b.booking_date, b.status`,
      [input.bookingId, input.userId, input.nowUtcIso]
    );

    if (bookingUpdate.rowCount === 0) {
      const latest = await client.query<BookingWithEventRow>(
        `SELECT b.id, b.user_id, b.event_id, b.ticket_count, b.total_price, b.booking_date, b.status,
                e.event_date_time
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         WHERE b.id = $1`,
        [input.bookingId]
      );
      const current = latest.rows[0];
      if (!current) {
        return { ok: false, reason: 'not_found' };
      }
      if (current.user_id !== input.userId) {
        return { ok: false, reason: 'forbidden' };
      }
      if (current.event_date_time <= input.nowUtcIso) {
        return { ok: false, reason: 'event_started' };
      }
      return { ok: false, reason: 'already_cancelled' };
    }

    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1
       WHERE id = $2`,
      [row.ticket_count, row.event_id]
    );

    return {
      ok: true,
      booking: {
        ...mapBooking(row),
        status: 'cancelled',
      },
    };
  });
}
