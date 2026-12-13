import type Database from 'better-sqlite3';
import { getDatabase } from './database';
import {
  buildQrPayload,
  createTicketRef,
  DEMO_PAYMENTS_NOTICE,
  DEMO_REFUND_NOTICE,
  DEMO_TICKET_VERIFY_NOTICE,
  DEMO_TICKETS_NOTICE,
  parseAndVerifyQrPayload,
  type TicketDocument,
  type TicketStatus,
} from '../services/tickets';
import type { BookingRecord } from './bookingRepository';

export interface TicketRecord {
  id: number;
  bookingId: number;
  ticketRef: string;
  qrPayload: string;
  status: TicketStatus;
  checkedInAt: string | null;
  checkedInBy: number | null;
  seatLabel: string | null;
  unitPrice: number;
  createdAt: string;
}

export interface RefundRecord {
  id: number;
  bookingId: number;
  userId: number;
  amount: number;
  reason: string | null;
  status: 'completed' | 'pending' | 'failed';
  createdAt: string;
}

interface TicketDbRow {
  id: number;
  booking_id: number;
  ticket_ref: string;
  qr_payload: string;
  status: TicketStatus;
  checked_in_at: string | null;
  checked_in_by: number | null;
  seat_label: string | null;
  unit_price: number;
  created_at: string;
}

interface RefundDbRow {
  id: number;
  booking_id: number;
  user_id: number;
  amount: number;
  reason: string | null;
  status: 'completed' | 'pending' | 'failed';
  created_at: string;
}

function mapTicket(row: TicketDbRow): TicketRecord {
  return {
    id: row.id,
    bookingId: row.booking_id,
    ticketRef: row.ticket_ref,
    qrPayload: row.qr_payload,
    status: row.status,
    checkedInAt: row.checked_in_at,
    checkedInBy: row.checked_in_by,
    seatLabel: row.seat_label,
    unitPrice: Number(row.unit_price),
    createdAt: row.created_at,
  };
}

function mapRefund(row: RefundDbRow): RefundRecord {
  return {
    id: row.id,
    bookingId: row.booking_id,
    userId: row.user_id,
    amount: Number(row.amount),
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function issueTicketsForBooking(
  db: Database.Database,
  input: {
    bookingId: number;
    lines: Array<{ seatLabel?: string | null; unitPrice: number }>;
    nowUtcIso: string;
  }
): void {
  const insert = db.prepare(
    `INSERT INTO tickets (
       booking_id, ticket_ref, qr_payload, status, seat_label, unit_price, created_at
     ) VALUES (?, ?, ?, 'valid', ?, ?, ?)`
  );

  for (const line of input.lines) {
    let inserted = false;
    for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
      const ticketRef = createTicketRef();
      const qrPayload = buildQrPayload(ticketRef);
      try {
        insert.run(
          input.bookingId,
          ticketRef,
          qrPayload,
          line.seatLabel ?? null,
          line.unitPrice,
          input.nowUtcIso
        );
        inserted = true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!message.includes('UNIQUE') && !message.includes('unique')) {
          throw error;
        }
      }
    }
    if (!inserted) {
      throw new Error('Failed to allocate unique ticket reference');
    }
  }
}

export function cancelTicketsForBooking(db: Database.Database, bookingId: number): void {
  db.prepare(
    `UPDATE tickets
     SET status = 'cancelled'
     WHERE booking_id = ? AND status = 'valid'`
  ).run(bookingId);
}

export function listTicketsForUser(userId: number): {
  tickets: TicketRecord[];
  notice: string;
} {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT t.id, t.booking_id, t.ticket_ref, t.qr_payload, t.status,
              t.checked_in_at, t.checked_in_by, t.seat_label, t.unit_price, t.created_at
       FROM tickets t
       JOIN bookings b ON b.id = t.booking_id
       WHERE b.user_id = ?
       ORDER BY t.id ASC`
    )
    .all(userId) as TicketDbRow[];

  return {
    tickets: rows.map(mapTicket),
    notice: DEMO_TICKETS_NOTICE,
  };
}

export function findTicketByRefForUser(
  ticketRef: string,
  userId: number
): TicketRecord | null {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT t.id, t.booking_id, t.ticket_ref, t.qr_payload, t.status,
              t.checked_in_at, t.checked_in_by, t.seat_label, t.unit_price, t.created_at
       FROM tickets t
       JOIN bookings b ON b.id = t.booking_id
       WHERE t.ticket_ref = ? AND b.user_id = ?`
    )
    .get(ticketRef, userId) as TicketDbRow | undefined;

  return row ? mapTicket(row) : null;
}

const TICKET_DOCUMENT_SQL = `SELECT t.ticket_ref, t.qr_payload, t.status, t.seat_label, t.unit_price,
            b.id AS booking_id, b.ticket_count, b.total_price,
            e.name AS event_name, e.venue, e.event_date_time, e.event_code,
            (SELECT method FROM demo_payments
              WHERE booking_id = b.id AND status = 'succeeded'
              ORDER BY id DESC LIMIT 1) AS payment_method,
            (SELECT amount FROM demo_payments
              WHERE booking_id = b.id AND status = 'succeeded'
              ORDER BY id DESC LIMIT 1) AS payment_amount,
            (SELECT transaction_ref FROM demo_payments
              WHERE booking_id = b.id AND status = 'succeeded'
              ORDER BY id DESC LIMIT 1) AS transaction_ref
     FROM tickets t
     JOIN bookings b ON b.id = t.booking_id
     JOIN events e ON e.id = b.event_id`;

interface TicketDocumentRow {
  ticket_ref: string;
  qr_payload: string;
  status: string;
  seat_label: string | null;
  unit_price: number;
  booking_id: number;
  ticket_count: number;
  total_price: number;
  event_name: string;
  venue: string;
  event_date_time: string;
  event_code: string;
  payment_method: string | null;
  payment_amount: number | null;
  transaction_ref: string | null;
}

function mapTicketDocument(row: TicketDocumentRow): TicketDocument {
  return {
    ticketRef: row.ticket_ref,
    qrPayload: row.qr_payload,
    status: row.status,
    seatLabel: row.seat_label,
    unitPrice: Number(row.unit_price),
    bookingId: row.booking_id,
    ticketCount: row.ticket_count,
    totalPrice: Number(row.total_price),
    eventName: row.event_name,
    venue: row.venue,
    eventDateTime: row.event_date_time,
    eventCode: row.event_code,
    paymentMethod: row.payment_method,
    paymentAmount: row.payment_amount == null ? null : Number(row.payment_amount),
    transactionRef: row.transaction_ref,
  };
}

export function findTicketDocumentForUser(
  ticketRef: string,
  userId: number
): TicketDocument | null {
  const db = getDatabase();
  const row = db
    .prepare(`${TICKET_DOCUMENT_SQL} WHERE t.ticket_ref = ? AND b.user_id = ?`)
    .get(ticketRef, userId) as TicketDocumentRow | undefined;
  return row ? mapTicketDocument(row) : null;
}

export function findTicketByRef(ticketRef: string): TicketRecord | null {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT id, booking_id, ticket_ref, qr_payload, status,
              checked_in_at, checked_in_by, seat_label, unit_price, created_at
       FROM tickets
       WHERE ticket_ref = ?`
    )
    .get(ticketRef) as TicketDbRow | undefined;

  return row ? mapTicket(row) : null;
}

export type VerifyTicketResult =
  | { ok: true; ticket: TicketRecord; notice: string }
  | { ok: false; reason: 'not_found' | 'invalid_payload' };

export function verifyTicket(input: {
  ticketRef?: string;
  qrPayload?: string;
}): VerifyTicketResult {
  let ticketRef = input.ticketRef?.trim();
  if (input.qrPayload) {
    const parsed = parseAndVerifyQrPayload(input.qrPayload.trim());
    if (!parsed) {
      return { ok: false, reason: 'invalid_payload' };
    }
    ticketRef = parsed;
  }

  if (!ticketRef) {
    return { ok: false, reason: 'not_found' };
  }

  const ticket = findTicketByRef(ticketRef);
  if (!ticket) {
    return { ok: false, reason: 'not_found' };
  }

  return { ok: true, ticket, notice: DEMO_TICKET_VERIFY_NOTICE };
}

export type CheckInTicketResult =
  | { ok: true; ticket: TicketRecord; notice: string }
  | {
      ok: false;
      reason: 'not_found' | 'invalid_payload' | 'already_checked_in' | 'not_valid';
    };

export function checkInTicket(input: {
  ticketRef?: string;
  qrPayload?: string;
  adminUserId: number;
  nowUtcIso: string;
}): CheckInTicketResult {
  const verified = verifyTicket({
    ticketRef: input.ticketRef,
    qrPayload: input.qrPayload,
  });
  if (!verified.ok) {
    return verified;
  }

  if (verified.ticket.status === 'checked_in') {
    return { ok: false, reason: 'already_checked_in' };
  }
  if (verified.ticket.status !== 'valid') {
    return { ok: false, reason: 'not_valid' };
  }

  const db = getDatabase();
  const update = db
    .prepare(
      `UPDATE tickets
       SET status = 'checked_in', checked_in_at = ?, checked_in_by = ?
       WHERE ticket_ref = ? AND status = 'valid'`
    )
    .run(input.nowUtcIso, input.adminUserId, verified.ticket.ticketRef);

  if (update.changes === 0) {
    return { ok: false, reason: 'already_checked_in' };
  }

  const ticket = findTicketByRef(verified.ticket.ticketRef);
  if (!ticket) {
    return { ok: false, reason: 'not_found' };
  }

  return { ok: true, ticket, notice: DEMO_TICKET_VERIFY_NOTICE };
}

export type RefundBookingResult =
  | {
      ok: true;
      refund: RefundRecord;
      booking: BookingRecord;
      notice: string;
    }
  | {
      ok: false;
      reason:
        | 'not_found'
        | 'forbidden'
        | 'already_refunded'
        | 'event_started'
        | 'no_tickets';
    };

export function refundBookingAtomic(input: {
  bookingId: number;
  userId: number;
  reason?: string | null;
  nowUtcIso: string;
}): RefundBookingResult {
  const db = getDatabase();

  const run = db.transaction((): RefundBookingResult => {
    const row = db
      .prepare(
        `SELECT b.id, b.user_id, b.event_id, b.ticket_count, b.total_price, b.booking_date, b.status,
                e.event_date_time
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         WHERE b.id = ?`
      )
      .get(input.bookingId) as
      | {
          id: number;
          user_id: number;
          event_id: number;
          ticket_count: number;
          total_price: number;
          booking_date: string;
          status: 'confirmed' | 'cancelled';
          event_date_time: string;
        }
      | undefined;

    if (!row) {
      return { ok: false, reason: 'not_found' };
    }
    if (row.user_id !== input.userId) {
      return { ok: false, reason: 'forbidden' };
    }

    const existing = db
      .prepare(`SELECT id FROM refunds WHERE booking_id = ?`)
      .get(input.bookingId) as { id: number } | undefined;
    if (existing) {
      return { ok: false, reason: 'already_refunded' };
    }

    if (row.event_date_time <= input.nowUtcIso && row.status === 'confirmed') {
      return { ok: false, reason: 'event_started' };
    }

    if (row.status === 'confirmed') {
      const bookingUpdate = db
        .prepare(
          `UPDATE bookings
           SET status = 'cancelled'
           WHERE id = ? AND status = 'confirmed'`
        )
        .run(input.bookingId);

      if (bookingUpdate.changes === 1) {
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
      }
    }

    db.prepare(
      `UPDATE tickets
       SET status = 'refunded'
       WHERE booking_id = ? AND status IN ('valid', 'cancelled', 'checked_in')`
    ).run(input.bookingId);

    const refundInsert = db
      .prepare(
        `INSERT INTO refunds (booking_id, user_id, amount, reason, status, created_at)
         VALUES (?, ?, ?, ?, 'completed', ?)`
      )
      .run(
        input.bookingId,
        input.userId,
        Number(row.total_price),
        input.reason?.trim() || null,
        input.nowUtcIso
      );

    return {
      ok: true,
      notice: DEMO_REFUND_NOTICE,
      refund: {
        id: Number(refundInsert.lastInsertRowid),
        bookingId: input.bookingId,
        userId: input.userId,
        amount: Number(row.total_price),
        reason: input.reason?.trim() || null,
        status: 'completed',
        createdAt: input.nowUtcIso,
      },
      booking: {
        id: row.id,
        userId: row.user_id,
        eventId: row.event_id,
        ticketCount: row.ticket_count,
        totalPrice: Number(row.total_price),
        bookingDate: row.booking_date,
        status: 'cancelled',
      },
    };
  });

  try {
    return run.immediate();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('UNIQUE') || message.includes('unique')) {
      return { ok: false, reason: 'already_refunded' };
    }
    throw error;
  }
}

export function listDemoPaymentsForUser(userId: number): {
  payments: Array<{
    id: number;
    bookingId: number | null;
    eventId: number;
    amount: number;
    currency: string;
    method: string;
    status: string;
    transactionRef: string;
    createdAt: string;
  }>;
  notice: string;
} {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, booking_id, event_id, amount, currency, method, status,
              transaction_ref, created_at
       FROM demo_payments
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`
    )
    .all(userId) as Array<{
    id: number;
    booking_id: number | null;
    event_id: number;
    amount: number;
    currency: string;
    method: string;
    status: string;
    transaction_ref: string;
    created_at: string;
  }>;

  return {
    notice: DEMO_PAYMENTS_NOTICE,
    payments: rows.map((row) => ({
      id: row.id,
      bookingId: row.booking_id,
      eventId: row.event_id,
      amount: Number(row.amount),
      currency: row.currency,
      method: row.method,
      status: row.status,
      transactionRef: row.transaction_ref,
      createdAt: row.created_at,
    })),
  };
}
