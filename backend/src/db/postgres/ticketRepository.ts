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
} from '../../services/tickets';
import type { PoolClient } from 'pg';
import { toMoneyNumber } from './money';
import { hasEventStarted } from './time';
import type { PostgresExecutor } from './types';
import { withTransaction } from './types';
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

interface TicketRow {
  id: number;
  booking_id: number;
  ticket_ref: string;
  qr_payload: string;
  status: TicketStatus;
  checked_in_at: string | Date | null;
  checked_in_by: number | null;
  seat_label: string | null;
  unit_price: string | number;
  created_at: string | Date;
}

interface RefundRow {
  id: number;
  booking_id: number;
  user_id: number;
  amount: string | number;
  reason: string | null;
  status: 'completed' | 'pending' | 'failed';
  created_at: string | Date;
}

function toIso(value: string | Date | null): string | null {
  if (value == null) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value;
}

function mapTicket(row: TicketRow): TicketRecord {
  return {
    id: row.id,
    bookingId: row.booking_id,
    ticketRef: row.ticket_ref,
    qrPayload: row.qr_payload,
    status: row.status,
    checkedInAt: toIso(row.checked_in_at),
    checkedInBy: row.checked_in_by,
    seatLabel: row.seat_label,
    unitPrice: toMoneyNumber(row.unit_price),
    createdAt: toIso(row.created_at) ?? '',
  };
}

function mapRefund(row: RefundRow): RefundRecord {
  return {
    id: row.id,
    bookingId: row.booking_id,
    userId: row.user_id,
    amount: toMoneyNumber(row.amount),
    reason: row.reason,
    status: row.status,
    createdAt: toIso(row.created_at) ?? '',
  };
}

export async function issueTicketsForBooking(
  client: PoolClient,
  input: {
    bookingId: number;
    lines: Array<{ seatLabel?: string | null; unitPrice: number }>;
    nowUtcIso: string;
  }
): Promise<void> {
  for (const line of input.lines) {
    let inserted = false;
    for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
      const ticketRef = createTicketRef();
      const qrPayload = buildQrPayload(ticketRef);
      try {
        await client.query(
          `INSERT INTO tickets (
             booking_id, ticket_ref, qr_payload, status, seat_label, unit_price, created_at
           ) VALUES ($1, $2, $3, 'valid', $4, $5, $6::timestamptz)`,
          [
            input.bookingId,
            ticketRef,
            qrPayload,
            line.seatLabel ?? null,
            line.unitPrice,
            input.nowUtcIso,
          ]
        );
        inserted = true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!message.includes('unique') && !message.includes('UNIQUE')) {
          throw error;
        }
      }
    }
    if (!inserted) {
      throw new Error('Failed to allocate unique ticket reference');
    }
  }
}

export async function cancelTicketsForBooking(
  client: PoolClient,
  bookingId: number
): Promise<void> {
  await client.query(
    `UPDATE tickets
     SET status = 'cancelled'
     WHERE booking_id = $1 AND status = 'valid'`,
    [bookingId]
  );
}

export async function listTicketsForUser(
  db: PostgresExecutor,
  userId: number
): Promise<{ tickets: TicketRecord[]; notice: string }> {
  const result = await db.query<TicketRow>(
    `SELECT t.id, t.booking_id, t.ticket_ref, t.qr_payload, t.status,
            t.checked_in_at, t.checked_in_by, t.seat_label, t.unit_price, t.created_at
     FROM tickets t
     JOIN bookings b ON b.id = t.booking_id
     WHERE b.user_id = $1
     ORDER BY t.id ASC`,
    [userId]
  );

  return {
    tickets: result.rows.map(mapTicket),
    notice: DEMO_TICKETS_NOTICE,
  };
}

export async function findTicketByRefForUser(
  db: PostgresExecutor,
  ticketRef: string,
  userId: number
): Promise<TicketRecord | null> {
  const result = await db.query<TicketRow>(
    `SELECT t.id, t.booking_id, t.ticket_ref, t.qr_payload, t.status,
            t.checked_in_at, t.checked_in_by, t.seat_label, t.unit_price, t.created_at
     FROM tickets t
     JOIN bookings b ON b.id = t.booking_id
     WHERE t.ticket_ref = $1 AND b.user_id = $2`,
    [ticketRef, userId]
  );
  return result.rows[0] ? mapTicket(result.rows[0]) : null;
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
  unit_price: number | string;
  booking_id: number;
  ticket_count: number;
  total_price: number | string;
  event_name: string;
  venue: string;
  event_date_time: Date | string;
  event_code: string;
  payment_method: string | null;
  payment_amount: number | string | null;
  transaction_ref: string | null;
}

function mapTicketDocument(row: TicketDocumentRow): TicketDocument {
  const eventDateTime =
    row.event_date_time instanceof Date
      ? row.event_date_time.toISOString()
      : String(row.event_date_time);
  return {
    ticketRef: row.ticket_ref,
    qrPayload: row.qr_payload,
    status: row.status,
    seatLabel: row.seat_label,
    unitPrice: toMoneyNumber(row.unit_price),
    bookingId: row.booking_id,
    ticketCount: row.ticket_count,
    totalPrice: toMoneyNumber(row.total_price),
    eventName: row.event_name,
    venue: row.venue,
    eventDateTime,
    eventCode: row.event_code,
    paymentMethod: row.payment_method,
    paymentAmount: row.payment_amount == null ? null : toMoneyNumber(row.payment_amount),
    transactionRef: row.transaction_ref,
  };
}

export async function findTicketDocumentForUser(
  db: PostgresExecutor,
  ticketRef: string,
  userId: number
): Promise<TicketDocument | null> {
  const result = await db.query<TicketDocumentRow>(
    `${TICKET_DOCUMENT_SQL} WHERE t.ticket_ref = $1 AND b.user_id = $2`,
    [ticketRef, userId]
  );
  return result.rows[0] ? mapTicketDocument(result.rows[0]) : null;
}

export async function findTicketByRef(
  db: PostgresExecutor,
  ticketRef: string
): Promise<TicketRecord | null> {
  const result = await db.query<TicketRow>(
    `SELECT id, booking_id, ticket_ref, qr_payload, status,
            checked_in_at, checked_in_by, seat_label, unit_price, created_at
     FROM tickets
     WHERE ticket_ref = $1`,
    [ticketRef]
  );
  return result.rows[0] ? mapTicket(result.rows[0]) : null;
}

export type VerifyTicketResult =
  | { ok: true; ticket: TicketRecord; notice: string }
  | { ok: false; reason: 'not_found' | 'invalid_payload' };

export async function verifyTicket(
  db: PostgresExecutor,
  input: { ticketRef?: string; qrPayload?: string }
): Promise<VerifyTicketResult> {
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

  const ticket = await findTicketByRef(db, ticketRef);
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

export async function checkInTicket(
  db: PostgresExecutor,
  input: {
    ticketRef?: string;
    qrPayload?: string;
    adminUserId: number;
    nowUtcIso: string;
  }
): Promise<CheckInTicketResult> {
  const verified = await verifyTicket(db, {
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

  const update = await db.query<TicketRow>(
    `UPDATE tickets
     SET status = 'checked_in',
         checked_in_at = $1::timestamptz,
         checked_in_by = $2
     WHERE ticket_ref = $3 AND status = 'valid'
     RETURNING id, booking_id, ticket_ref, qr_payload, status,
               checked_in_at, checked_in_by, seat_label, unit_price, created_at`,
    [input.nowUtcIso, input.adminUserId, verified.ticket.ticketRef]
  );

  if (update.rowCount === 0 || !update.rows[0]) {
    return { ok: false, reason: 'already_checked_in' };
  }

  return {
    ok: true,
    ticket: mapTicket(update.rows[0]),
    notice: DEMO_TICKET_VERIFY_NOTICE,
  };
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
      reason: 'not_found' | 'forbidden' | 'already_refunded' | 'event_started';
    };

export async function refundBookingAtomic(
  db: PostgresExecutor,
  input: {
    bookingId: number;
    userId: number;
    reason?: string | null;
    nowUtcIso: string;
  }
): Promise<RefundBookingResult> {
  try {
    return await withTransaction(db, async (client) => {
      const lookup = await client.query<{
        id: number;
        user_id: number;
        event_id: number;
        ticket_count: number;
        total_price: string | number;
        booking_date: string;
        status: 'confirmed' | 'cancelled';
        event_date_time: string;
      }>(
        `SELECT b.id, b.user_id, b.event_id, b.ticket_count, b.total_price, b.booking_date, b.status,
                e.event_date_time
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         WHERE b.id = $1
         FOR UPDATE OF b`,
        [input.bookingId]
      );

      const row = lookup.rows[0];
      if (!row) {
        return { ok: false, reason: 'not_found' };
      }
      if (row.user_id !== input.userId) {
        return { ok: false, reason: 'forbidden' };
      }

      const existing = await client.query<{ id: number }>(
        `SELECT id FROM refunds WHERE booking_id = $1`,
        [input.bookingId]
      );
      if (existing.rows[0]) {
        return { ok: false, reason: 'already_refunded' };
      }

      if (hasEventStarted(row.event_date_time, input.nowUtcIso) && row.status === 'confirmed') {
        return { ok: false, reason: 'event_started' };
      }

      if (row.status === 'confirmed') {
        await client.query(
          `SELECT id FROM events WHERE id = $1 FOR UPDATE`,
          [row.event_id]
        );

        const bookingUpdate = await client.query(
          `UPDATE bookings
           SET status = 'cancelled'
           WHERE id = $1 AND status = 'confirmed'`,
          [input.bookingId]
        );

        if (bookingUpdate.rowCount === 1) {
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
          if (bookingSeats.rows.length > 0) {
            await client.query(`DELETE FROM booking_seats WHERE booking_id = $1`, [
              input.bookingId,
            ]);
          }

          await client.query(
            `UPDATE events
             SET available_seats = available_seats + $1
             WHERE id = $2`,
            [row.ticket_count, row.event_id]
          );
        }
      }

      await client.query(
        `UPDATE tickets
         SET status = 'refunded'
         WHERE booking_id = $1 AND status IN ('valid', 'cancelled', 'checked_in')`,
        [input.bookingId]
      );

      const refundInsert = await client.query<RefundRow>(
        `INSERT INTO refunds (booking_id, user_id, amount, reason, status, created_at)
         VALUES ($1, $2, $3, $4, 'completed', $5::timestamptz)
         RETURNING id, booking_id, user_id, amount, reason, status, created_at`,
        [
          input.bookingId,
          input.userId,
          toMoneyNumber(row.total_price),
          input.reason?.trim() || null,
          input.nowUtcIso,
        ]
      );

      return {
        ok: true,
        notice: DEMO_REFUND_NOTICE,
        refund: mapRefund(refundInsert.rows[0]),
        booking: {
          id: row.id,
          userId: row.user_id,
          eventId: row.event_id,
          ticketCount: row.ticket_count,
          totalPrice: toMoneyNumber(row.total_price),
          bookingDate: row.booking_date,
          status: 'cancelled',
        },
      };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('unique') || message.includes('UNIQUE')) {
      return { ok: false, reason: 'already_refunded' };
    }
    throw error;
  }
}

export async function listDemoPaymentsForUser(
  db: PostgresExecutor,
  userId: number
): Promise<{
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
}> {
  const result = await db.query<{
    id: number;
    booking_id: number | null;
    event_id: number;
    amount: string | number;
    currency: string;
    method: string;
    status: string;
    transaction_ref: string;
    created_at: string | Date;
  }>(
    `SELECT id, booking_id, event_id, amount, currency, method, status,
            transaction_ref, created_at
     FROM demo_payments
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId]
  );

  return {
    notice: DEMO_PAYMENTS_NOTICE,
    payments: result.rows.map((row) => ({
      id: row.id,
      bookingId: row.booking_id,
      eventId: row.event_id,
      amount: toMoneyNumber(row.amount),
      currency: row.currency,
      method: row.method,
      status: row.status,
      transactionRef: row.transaction_ref,
      createdAt: toIso(row.created_at) ?? '',
    })),
  };
}
