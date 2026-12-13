import { calculateBookingTotal, toMoneyNumber } from './money';
import { hasEventStarted } from './time';
import type { PostgresExecutor } from './types';
import { withTransaction } from './types';
import { cancelTicketsForBooking, issueTicketsForBooking } from './ticketRepository';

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
  | {
      ok: false;
      reason: 'not_found' | 'past_event' | 'insufficient_seats' | 'reserved_seating_required';
    };

export type CancelBookingResult =
  | { ok: true; booking: BookingRecord }
  | { ok: false; reason: 'not_found' | 'forbidden' | 'already_cancelled' | 'event_started' };

interface EventLockRow {
  id: number;
  event_date_time: string;
  ticket_price: string | number;
  available_seats: number;
  seating_mode?: string;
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

export interface BookingWithEventRecord extends BookingRecord {
  eventCode: string;
  eventName: string;
  venue: string;
  category: string;
  eventDateTime: string;
  coverImageUrl: string | null;
  paymentSource: 'demo' | 'direct';
  refund: { status: string; amount: number } | null;
}

interface BookingWithEventRow extends BookingRow {
  event_code: string;
  event_name: string;
  venue: string;
  category: string;
  event_date_time: string;
  cover_image_url: string | null;
  refund_status: string | null;
  refund_amount: string | number | null;
  demo_payment_count: string | number;
}

function mapBooking(row: BookingRow): BookingRecord {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    ticketCount: row.ticket_count,
    totalPrice: toMoneyNumber(row.total_price),
    bookingDate: row.booking_date,
    status: row.status,
  };
}

export async function listBookingsByUserId(
  db: PostgresExecutor,
  userId: number
): Promise<BookingWithEventRecord[]> {
  const result = await db.query<BookingWithEventRow>(
    `SELECT b.id, b.user_id, b.event_id, b.ticket_count, b.total_price, b.booking_date, b.status,
            e.event_code, e.name AS event_name, e.venue, e.category, e.event_date_time,
            e.cover_image_url,
            (SELECT status FROM refunds WHERE booking_id = b.id ORDER BY id DESC LIMIT 1) AS refund_status,
            (SELECT amount FROM refunds WHERE booking_id = b.id ORDER BY id DESC LIMIT 1) AS refund_amount,
            (SELECT COUNT(*) FROM demo_payments WHERE booking_id = b.id AND status = 'succeeded') AS demo_payment_count
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1
     ORDER BY b.booking_date DESC, b.id DESC`,
    [userId]
  );

  return result.rows.map((row) => ({
    ...mapBooking(row),
    eventCode: String(row.event_code),
    eventName: row.event_name,
    venue: row.venue,
    category: row.category,
    eventDateTime: row.event_date_time,
    coverImageUrl: row.cover_image_url?.trim() || null,
    paymentSource: Number(row.demo_payment_count) > 0 ? 'demo' : 'direct',
    refund: row.refund_status
      ? { status: row.refund_status, amount: toMoneyNumber(row.refund_amount ?? 0) }
      : null,
  }));
}

/**
 * Lock order for all booking transactions: events row first, then bookings row.
 * Keeping this order avoids deadlocks with concurrent book/cancel traffic.
 */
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
      `SELECT id, event_date_time, ticket_price, available_seats, seating_mode
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [input.eventId]
    );

    const event = eventResult.rows[0];
    if (!event) {
      return { ok: false, reason: 'not_found' };
    }

    if (event.seating_mode === 'reserved') {
      return { ok: false, reason: 'reserved_seating_required' };
    }

    if (hasEventStarted(event.event_date_time, input.nowUtcIso)) {
      return { ok: false, reason: 'past_event' };
    }

    // Seat decrement stays conditional on capacity and start-time under the event lock.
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
      if (hasEventStarted(event.event_date_time, input.nowUtcIso)) {
        return { ok: false, reason: 'past_event' };
      }
      return { ok: false, reason: 'insufficient_seats' };
    }

    const totalPrice = calculateBookingTotal(event.ticket_price, input.ticketCount);

    const insertResult = await client.query<BookingRow>(
      `INSERT INTO bookings (user_id, event_id, ticket_count, total_price, booking_date, status)
       VALUES ($1, $2, $3, $4, $5, 'confirmed')
       RETURNING id, user_id, event_id, ticket_count, total_price, booking_date, status`,
      [input.userId, input.eventId, input.ticketCount, totalPrice, input.nowUtcIso]
    );

    const booking = mapBooking(insertResult.rows[0]);
    const unitPrice = toMoneyNumber(event.ticket_price);
    await issueTicketsForBooking(client, {
      bookingId: booking.id,
      nowUtcIso: input.nowUtcIso,
      lines: Array.from({ length: input.ticketCount }, () => ({
        seatLabel: null,
        unitPrice,
      })),
    });

    return {
      ok: true,
      booking,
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
    const lookup = await client.query<{ event_id: number }>(
      `SELECT event_id
       FROM bookings
       WHERE id = $1`,
      [input.bookingId]
    );

    const eventId = lookup.rows[0]?.event_id;
    if (eventId === undefined) {
      return { ok: false, reason: 'not_found' };
    }

    // 1) Lock event first (same order as createBookingAtomic).
    const eventLock = await client.query<EventLockRow>(
      `SELECT id, event_date_time, ticket_price, available_seats
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId]
    );
    const event = eventLock.rows[0];
    if (!event) {
      return { ok: false, reason: 'not_found' };
    }

    // 2) Lock booking second.
    const bookingLock = await client.query<BookingRow>(
      `SELECT id, user_id, event_id, ticket_count, total_price, booking_date, status
       FROM bookings
       WHERE id = $1
       FOR UPDATE`,
      [input.bookingId]
    );

    const row = bookingLock.rows[0];
    if (!row) {
      return { ok: false, reason: 'not_found' };
    }

    if (row.user_id !== input.userId) {
      return { ok: false, reason: 'forbidden' };
    }

    if (row.status !== 'confirmed') {
      return { ok: false, reason: 'already_cancelled' };
    }

    if (hasEventStarted(event.event_date_time, input.nowUtcIso)) {
      return { ok: false, reason: 'event_started' };
    }

    const bookingUpdate = await client.query<BookingRow>(
      `UPDATE bookings
       SET status = 'cancelled'
       WHERE id = $1
         AND user_id = $2
         AND status = 'confirmed'
         AND event_id = $3
       RETURNING id, user_id, event_id, ticket_count, total_price, booking_date, status`,
      [input.bookingId, input.userId, eventId]
    );

    if (bookingUpdate.rowCount === 0) {
      return { ok: false, reason: 'already_cancelled' };
    }

    const bookingSeats = await client.query<{
      seat_id: number;
      ticket_category_id: number;
      is_accessible: boolean;
    }>(
      `SELECT bs.seat_id, bs.ticket_category_id, s.is_accessible
       FROM booking_seats bs
       JOIN seats s ON s.id = bs.seat_id
       WHERE bs.booking_id = $1`,
      [input.bookingId]
    );

    if (bookingSeats.rows.length > 0) {
      for (const seat of bookingSeats.rows) {
        const restoreStatus = seat.is_accessible ? 'accessible' : 'available';
        await client.query(
          `UPDATE seats SET status = $1 WHERE id = $2 AND status = 'booked'`,
          [restoreStatus, seat.seat_id]
        );
        await client.query(
          `UPDATE ticket_categories
           SET available_count = available_count + 1
           WHERE id = $1`,
          [seat.ticket_category_id]
        );
      }
      await client.query(`DELETE FROM booking_seats WHERE booking_id = $1`, [input.bookingId]);
    }

    // Restore seats only after the booking row successfully flipped to cancelled.
    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1
       WHERE id = $2`,
      [row.ticket_count, eventId]
    );

    await cancelTicketsForBooking(client, input.bookingId);

    return {
      ok: true,
      booking: {
        ...mapBooking(row),
        status: 'cancelled',
      },
    };
  });
}
