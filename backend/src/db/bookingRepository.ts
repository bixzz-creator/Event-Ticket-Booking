import { getDatabase } from './database';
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
  seating_mode?: string;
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

interface BookingWithEventDateRow extends BookingDbRow {
  event_date_time: string;
}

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
      .prepare(
        'SELECT id, event_date_time, ticket_price, available_seats, seating_mode FROM events WHERE id = ?'
      )
      .get(input.eventId) as EventBookingRow | undefined;

    if (!event) {
      return { ok: false, reason: 'not_found' };
    }

    if (event.seating_mode === 'reserved') {
      return { ok: false, reason: 'reserved_seating_required' };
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

    const bookingId = Number(insertResult.lastInsertRowid);
    const unitPrice = Number(event.ticket_price);
    issueTicketsForBooking(db, {
      bookingId,
      nowUtcIso: input.nowUtcIso,
      lines: Array.from({ length: input.ticketCount }, () => ({
        seatLabel: null,
        unitPrice,
      })),
    });

    return {
      ok: true,
      booking: {
        id: bookingId,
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

interface BookingWithEventDetailsRow extends BookingDbRow {
  event_code: string;
  event_name: string;
  venue: string;
  category: string;
  event_date_time: string;
  cover_image_url: string | null;
  refund_status: string | null;
  refund_amount: number | null;
  demo_payment_count: number;
}

export function listBookingsByUserId(userId: number): BookingWithEventRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT b.id, b.user_id, b.event_id, b.ticket_count, b.total_price, b.booking_date, b.status,
              e.event_code, e.name AS event_name, e.venue, e.category, e.event_date_time,
              e.cover_image_url,
              (SELECT status FROM refunds WHERE booking_id = b.id ORDER BY id DESC LIMIT 1) AS refund_status,
              (SELECT amount FROM refunds WHERE booking_id = b.id ORDER BY id DESC LIMIT 1) AS refund_amount,
              (SELECT COUNT(*) FROM demo_payments WHERE booking_id = b.id AND status = 'succeeded') AS demo_payment_count
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.user_id = ?
       ORDER BY b.booking_date DESC, b.id DESC`
    )
    .all(userId) as BookingWithEventDetailsRow[];

  return rows.map((row) => ({
    ...mapBookingRow(row),
    eventCode: row.event_code,
    eventName: row.event_name,
    venue: row.venue,
    category: row.category,
    eventDateTime: row.event_date_time,
    coverImageUrl: row.cover_image_url?.trim() || null,
    paymentSource: Number(row.demo_payment_count) > 0 ? 'demo' : 'direct',
    refund: row.refund_status
      ? { status: row.refund_status, amount: Number(row.refund_amount ?? 0) }
      : null,
  }));
}

export function cancelBookingAtomic(input: {
  bookingId: number;
  userId: number;
  nowUtcIso: string;
}): CancelBookingResult {
  const db = getDatabase();

  const runTransaction = db.transaction((): CancelBookingResult => {
    const row = db
      .prepare(
        `SELECT b.id, b.user_id, b.event_id, b.ticket_count, b.total_price, b.booking_date, b.status,
                e.event_date_time
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         WHERE b.id = ?`
      )
      .get(input.bookingId) as BookingWithEventDateRow | undefined;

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

    const bookingUpdate = db
      .prepare(
        `UPDATE bookings
         SET status = 'cancelled'
         WHERE id = ? AND status = 'confirmed'`
      )
      .run(input.bookingId);

    if (bookingUpdate.changes === 0) {
      return { ok: false, reason: 'already_cancelled' };
    }

    const bookingSeats = db
      .prepare(
        `SELECT bs.seat_id, bs.ticket_category_id, s.is_accessible
         FROM booking_seats bs
         JOIN seats s ON s.id = bs.seat_id
         WHERE bs.booking_id = ?`
      )
      .all(input.bookingId) as Array<{
      seat_id: number;
      ticket_category_id: number;
      is_accessible: number;
    }>;

    if (bookingSeats.length > 0) {
      for (const seat of bookingSeats) {
        const restoreStatus = seat.is_accessible ? 'accessible' : 'available';
        db.prepare(
          `UPDATE seats SET status = ? WHERE id = ? AND status = 'booked'`
        ).run(restoreStatus, seat.seat_id);
        db.prepare(
          `UPDATE ticket_categories
           SET available_count = available_count + 1
           WHERE id = ?`
        ).run(seat.ticket_category_id);
      }
      db.prepare(`DELETE FROM booking_seats WHERE booking_id = ?`).run(input.bookingId);
    }

    db.prepare(
      `UPDATE events
       SET available_seats = available_seats + ?
       WHERE id = ?`
    ).run(row.ticket_count, row.event_id);

    cancelTicketsForBooking(db, input.bookingId);

    return {
      ok: true,
      booking: {
        ...mapBookingRow(row),
        status: 'cancelled',
      },
    };
  });

  return runTransaction.immediate();
}
