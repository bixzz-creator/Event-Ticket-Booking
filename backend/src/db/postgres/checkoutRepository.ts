import {
  createTransactionRef,
  DEMO_CHECKOUT_NOTICE,
  resolveDemoAccount,
  type DemoPaymentMethod,
} from '../../services/demoPayments';
import type { CheckoutPreview, CheckoutSeatLine, PayResult, PreviewResult } from '../checkoutRepository';
import { toMoneyNumber } from './money';
import { releaseExpiredHolds, toIsoString } from './seatingRepository';
import { issueTicketsForBooking } from './ticketRepository';
import type { PostgresExecutor } from './types';
import { withTransaction } from './types';

type LoadedHold =
  | {
      ok: true;
      hold: {
        id: number;
        user_id: number;
        event_id: number;
        status: string;
        expires_at: string;
      };
      event: {
        id: number;
        name: string;
        venue: string;
        category: string;
        event_date_time: string;
        cover_image_url: string | null;
      };
      seats: Array<{
        seat_id: number;
        section: string;
        row_label: string;
        seat_number: string;
        category_code: string;
        category_name: string;
        unit_price: string | number;
        ticket_category_id: number;
      }>;
    }
  | { ok: false; reason: 'not_found' | 'forbidden' | 'expired' };

async function loadActiveHold(
  db: PostgresExecutor,
  input: { holdId: number; userId: number; eventId: number; nowUtcIso: string }
): Promise<LoadedHold> {
  await releaseExpiredHolds(db, input.nowUtcIso);

  const holdResult = await db.query<{
    id: number;
    user_id: number;
    event_id: number;
    status: string;
    expires_at: string | Date;
  }>(
    `SELECT id, user_id, event_id, status, expires_at
     FROM seat_holds
     WHERE id = $1`,
    [input.holdId]
  );

  const holdRow = holdResult.rows[0];
  if (!holdRow || holdRow.event_id !== input.eventId) {
    return { ok: false, reason: 'not_found' };
  }
  if (holdRow.user_id !== input.userId) {
    return { ok: false, reason: 'forbidden' };
  }

  const expiresAt = toIsoString(holdRow.expires_at);
  if (holdRow.status !== 'active' || expiresAt <= input.nowUtcIso) {
    return { ok: false, reason: 'expired' };
  }

  const eventResult = await db.query<{
    id: number;
    name: string;
    venue: string;
    category: string;
    event_date_time: string;
    cover_image_url: string | null;
  }>(
    `SELECT id, name, venue, category, event_date_time, cover_image_url FROM events WHERE id = $1`,
    [input.eventId]
  );
  const event = eventResult.rows[0];
  if (!event) {
    return { ok: false, reason: 'not_found' };
  }

  const seatsResult = await db.query<{
    seat_id: number;
    section: string;
    row_label: string;
    seat_number: string;
    category_code: string;
    category_name: string;
    unit_price: string | number;
    ticket_category_id: number;
  }>(
    `SELECT s.id AS seat_id, s.section, s.row_label, s.seat_number,
            c.code AS category_code, c.name AS category_name, c.price AS unit_price,
            shi.ticket_category_id
     FROM seat_hold_items shi
     JOIN seats s ON s.id = shi.seat_id
     JOIN ticket_categories c ON c.id = shi.ticket_category_id
     WHERE shi.hold_id = $1
     ORDER BY c.sort_order ASC, s.section ASC, s.row_label ASC, s.seat_number ASC`,
    [input.holdId]
  );

  if (!seatsResult.rows.length) {
    return { ok: false, reason: 'expired' };
  }

  return {
    ok: true,
    hold: {
      id: holdRow.id,
      user_id: holdRow.user_id,
      event_id: holdRow.event_id,
      status: holdRow.status,
      expires_at: expiresAt,
    },
    event,
    seats: seatsResult.rows,
  };
}

async function applyPromo(
  db: PostgresExecutor,
  input: {
    promoCode: string | null | undefined;
    eventId: number;
    subtotal: number;
    nowUtcIso: string;
  }
): Promise<
  | { ok: true; promoCode: string | null; discountAmount: number }
  | { ok: false; reason: 'invalid_promo' }
> {
  if (!input.promoCode || !input.promoCode.trim()) {
    return { ok: true, promoCode: null, discountAmount: 0 };
  }

  const code = input.promoCode.trim().toUpperCase();
  const promoResult = await db.query<{
    code: string;
    discount_type: 'percent' | 'flat';
    discount_value: string | number;
    event_id: number | null;
    max_redemptions: number | null;
    redemption_count: number;
    is_active: boolean;
    expires_at: string | Date | null;
  }>(
    `SELECT code, discount_type, discount_value, event_id, max_redemptions, redemption_count,
            is_active, expires_at
     FROM promo_codes
     WHERE UPPER(code::text) = $1`,
    [code]
  );

  const promo = promoResult.rows[0];
  if (!promo || !promo.is_active) {
    return { ok: false, reason: 'invalid_promo' };
  }
  if (promo.event_id != null && promo.event_id !== input.eventId) {
    return { ok: false, reason: 'invalid_promo' };
  }
  if (promo.expires_at && toIsoString(promo.expires_at) <= input.nowUtcIso) {
    return { ok: false, reason: 'invalid_promo' };
  }
  if (promo.max_redemptions != null && promo.redemption_count >= promo.max_redemptions) {
    return { ok: false, reason: 'invalid_promo' };
  }

  let discountAmount =
    promo.discount_type === 'percent'
      ? Number(((input.subtotal * toMoneyNumber(promo.discount_value)) / 100).toFixed(2))
      : toMoneyNumber(promo.discount_value);
  discountAmount = Math.min(discountAmount, input.subtotal);

  return { ok: true, promoCode: promo.code, discountAmount };
}

export async function previewCheckout(
  db: PostgresExecutor,
  input: {
    userId: number;
    eventId: number;
    holdId: number;
    promoCode?: string | null;
    nowUtcIso: string;
  }
): Promise<PreviewResult> {
  const loaded = await loadActiveHold(db, input);
  if (!loaded.ok) {
    return loaded;
  }

  const seats: CheckoutSeatLine[] = loaded.seats.map((seat) => ({
    seatId: seat.seat_id,
    label: `${seat.section}-${seat.row_label}${seat.seat_number}`,
    categoryCode: seat.category_code,
    categoryName: seat.category_name,
    unitPrice: toMoneyNumber(seat.unit_price),
  }));
  const subtotal = Number(seats.reduce((sum, seat) => sum + seat.unitPrice, 0).toFixed(2));
  const promo = await applyPromo(db, {
    promoCode: input.promoCode,
    eventId: input.eventId,
    subtotal,
    nowUtcIso: input.nowUtcIso,
  });
  if (!promo.ok) {
    return promo;
  }

  return {
    ok: true,
    preview: {
      eventId: input.eventId,
      holdId: input.holdId,
      admission: 'reserved',
      quantity: seats.length,
      eventName: loaded.event.name,
      venue: loaded.event.venue,
      eventDateTime: loaded.event.event_date_time,
      category: loaded.event.category,
      coverImageUrl: loaded.event.cover_image_url?.trim() || null,
      seats,
      subtotal,
      discountAmount: promo.discountAmount,
      total: Number((subtotal - promo.discountAmount).toFixed(2)),
      currency: 'INR',
      promoCode: promo.promoCode,
      expiresAt: loaded.hold.expires_at,
    } satisfies CheckoutPreview,
  };
}

export async function processDemoCheckout(
  db: PostgresExecutor,
  input: {
    userId: number;
    eventId: number;
    holdId: number;
    promoCode?: string | null;
    method: DemoPaymentMethod;
    demoAccountId: string;
    idempotencyKey: string;
    nowUtcIso: string;
  }
): Promise<PayResult> {
  const notice = DEMO_CHECKOUT_NOTICE;

  if (!input.idempotencyKey.trim()) {
    return { ok: false, reason: 'invalid_account', notice };
  }

  const existingResult = await db.query<{
    id: number;
    booking_id: number | null;
    status: string;
    method: DemoPaymentMethod;
    amount: string | number;
    transaction_ref: string;
    idempotency_key: string;
    failure_reason: string | null;
  }>(
    `SELECT id, booking_id, status, method, amount, transaction_ref, idempotency_key, failure_reason
     FROM demo_payments
     WHERE idempotency_key = $1`,
    [input.idempotencyKey]
  );

  const existing = existingResult.rows[0];
  if (existing) {
    if (existing.status === 'succeeded' && existing.booking_id) {
      const bookingResult = await db.query<{
        id: number;
        user_id: number;
        event_id: number;
        ticket_count: number;
        total_price: string | number;
        booking_date: string;
        status: 'confirmed';
      }>(
        `SELECT id, user_id, event_id, ticket_count, total_price, booking_date, status
         FROM bookings WHERE id = $1`,
        [existing.booking_id]
      );
      const booking = bookingResult.rows[0];
      return {
        ok: true,
        created: false,
        notice,
        booking: {
          id: booking.id,
          userId: booking.user_id,
          eventId: booking.event_id,
          ticketCount: booking.ticket_count,
          totalPrice: toMoneyNumber(booking.total_price),
          bookingDate: booking.booking_date,
          status: 'confirmed',
        },
        payment: {
          id: existing.id,
          status: 'succeeded',
          method: existing.method,
          amount: toMoneyNumber(existing.amount),
          currency: 'INR',
          transactionRef: existing.transaction_ref,
          idempotencyKey: existing.idempotency_key,
        },
      };
    }

    if (existing.status === 'failed' || existing.status === 'cancelled') {
      return {
        ok: false,
        reason: existing.status,
        notice,
        payment: {
          id: existing.id,
          status: existing.status,
          method: existing.method,
          amount: toMoneyNumber(existing.amount),
          currency: 'INR',
          transactionRef: existing.transaction_ref,
          idempotencyKey: existing.idempotency_key,
          failureReason: existing.failure_reason ?? undefined,
        },
      };
    }
  }

  const previewResult = await previewCheckout(db, {
    userId: input.userId,
    eventId: input.eventId,
    holdId: input.holdId,
    promoCode: input.promoCode,
    nowUtcIso: input.nowUtcIso,
  });
  if (!previewResult.ok) {
    return { ok: false, reason: previewResult.reason, notice };
  }

  const preview = previewResult.preview;
  const account = resolveDemoAccount(input.demoAccountId);
  if (!account || account.method !== input.method) {
    return { ok: false, reason: 'invalid_account', notice };
  }

  if (preview.total === 0) {
    if (input.method !== 'free' || account.method !== 'free') {
      return { ok: false, reason: 'invalid_account', notice };
    }
  } else if (input.method === 'free' || account.method === 'free') {
    return { ok: false, reason: 'invalid_account', notice };
  }

  try {
    return await withTransaction(db, async (client) => {
      const reloaded = await loadActiveHold(client, input);
      if (!reloaded.ok) {
        return { ok: false, reason: reloaded.reason, notice };
      }

      const transactionRef = createTransactionRef(new Date(input.nowUtcIso));
      const amount = preview.total;

      if (account.outcome === 'failure' || account.outcome === 'cancel') {
        const status = account.outcome === 'failure' ? 'failed' : 'cancelled';
        const insert = await client.query<{ id: number }>(
          `INSERT INTO demo_payments (
             booking_id, user_id, event_id, amount, currency, method, status,
             transaction_ref, idempotency_key, failure_reason, created_at, updated_at
           ) VALUES (NULL, $1, $2, $3, 'INR', $4, $5, $6, $7, $8, $9::timestamptz, $9::timestamptz)
           RETURNING id`,
          [
            input.userId,
            input.eventId,
            amount,
            input.method,
            status,
            transactionRef,
            input.idempotencyKey,
            status === 'failed'
              ? 'Demo payment declined by dummy account'
              : 'Demo payment cancelled by user',
            input.nowUtcIso,
          ]
        );

        return {
          ok: false,
          reason: status,
          notice,
          payment: {
            id: insert.rows[0].id,
            status,
            method: input.method,
            amount,
            currency: 'INR',
            transactionRef,
            idempotencyKey: input.idempotencyKey,
            failureReason:
              status === 'failed'
                ? 'Demo payment declined by dummy account'
                : 'Demo payment cancelled by user',
          },
        } satisfies PayResult;
      }

      const bookingInsert = await client.query<{
        id: number;
        user_id: number;
        event_id: number;
        ticket_count: number;
        total_price: string | number;
        booking_date: string;
        status: 'confirmed';
      }>(
        `INSERT INTO bookings (
           user_id, event_id, ticket_count, total_price, booking_date, status,
           hold_id, promo_code, discount_amount, payment_status, idempotency_key
         ) VALUES ($1, $2, $3, $4, $5, 'confirmed', $6, $7, $8, 'succeeded', $9)
         RETURNING id, user_id, event_id, ticket_count, total_price, booking_date, status`,
        [
          input.userId,
          input.eventId,
          preview.seats.length,
          amount,
          input.nowUtcIso,
          input.holdId,
          preview.promoCode,
          preview.discountAmount,
          input.idempotencyKey,
        ]
      );
      const bookingId = bookingInsert.rows[0].id;

      for (const seat of reloaded.seats) {
        const seatUpdate = await client.query(
          `UPDATE seats SET status = 'booked' WHERE id = $1 AND status = 'held'`,
          [seat.seat_id]
        );
        if (seatUpdate.rowCount === 0) {
          throw new Error('INSUFFICIENT_EVENT_SEATS');
        }
        await client.query(
          `INSERT INTO booking_seats (booking_id, seat_id, ticket_category_id, unit_price)
           VALUES ($1, $2, $3, $4)`,
          [bookingId, seat.seat_id, seat.ticket_category_id, toMoneyNumber(seat.unit_price)]
        );
      }

      const eventSeatUpdate = await client.query(
        `UPDATE events
         SET available_seats = available_seats - $1
         WHERE id = $2 AND available_seats >= $1`,
        [preview.seats.length, input.eventId]
      );
      if (eventSeatUpdate.rowCount === 0) {
        throw new Error('INSUFFICIENT_EVENT_SEATS');
      }

      await client.query(
        `UPDATE seat_holds SET status = 'converted' WHERE id = $1 AND status = 'active'`,
        [input.holdId]
      );

      if (preview.promoCode) {
        await client.query(
          `UPDATE promo_codes SET redemption_count = redemption_count + 1 WHERE UPPER(code::text) = $1`,
          [preview.promoCode.toUpperCase()]
        );
      }

      const paymentMethod = input.method === 'free' || amount === 0 ? 'free' : input.method;
      const paymentInsert = await client.query<{ id: number }>(
        `INSERT INTO demo_payments (
           booking_id, user_id, event_id, amount, currency, method, status,
           transaction_ref, idempotency_key, failure_reason, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, 'INR', $5, 'succeeded', $6, $7, NULL, $8::timestamptz, $8::timestamptz)
         RETURNING id`,
        [
          bookingId,
          input.userId,
          input.eventId,
          amount,
          paymentMethod,
          transactionRef,
          input.idempotencyKey,
          input.nowUtcIso,
        ]
      );

      await issueTicketsForBooking(client, {
        bookingId,
        nowUtcIso: input.nowUtcIso,
        lines: preview.seats.map((seat) => ({
          seatLabel: seat.label,
          unitPrice: seat.unitPrice,
        })),
      });

      return {
        ok: true,
        created: true,
        notice,
        booking: {
          id: bookingId,
          userId: input.userId,
          eventId: input.eventId,
          ticketCount: preview.seats.length,
          totalPrice: amount,
          bookingDate: input.nowUtcIso,
          status: 'confirmed',
        },
        payment: {
          id: paymentInsert.rows[0].id,
          status: 'succeeded',
          method: amount === 0 ? 'free' : input.method,
          amount,
          currency: 'INR',
          transactionRef,
          idempotencyKey: input.idempotencyKey,
        },
      } satisfies PayResult;
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_EVENT_SEATS') {
      return { ok: false, reason: 'expired', notice };
    }
    throw error;
  }
}

type GeneralAdmissionEvent = {
  id: number;
  name: string;
  venue: string;
  category: string;
  event_date_time: string | Date;
  ticket_price: string | number;
  available_seats: number;
  seating_mode: string | null;
  cover_image_url: string | null;
};

async function loadGeneralAdmissionEvent(
  db: PostgresExecutor,
  input: { eventId: number; quantity: number; nowUtcIso: string }
): Promise<
  | { ok: true; event: GeneralAdmissionEvent; eventDateTime: string; unitPrice: number }
  | {
      ok: false;
      reason: 'not_found' | 'invalid_quantity' | 'reserved_seating_required' | 'past_event' | 'insufficient_seats';
    }
> {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return { ok: false, reason: 'invalid_quantity' };
  }

  const eventResult = await db.query<GeneralAdmissionEvent>(
    `SELECT id, name, venue, category, event_date_time, ticket_price, available_seats, seating_mode, cover_image_url
     FROM events WHERE id = $1`,
    [input.eventId]
  );
  const event = eventResult.rows[0];
  if (!event) {
    return { ok: false, reason: 'not_found' };
  }
  if (event.seating_mode === 'reserved') {
    return { ok: false, reason: 'reserved_seating_required' };
  }
  const eventDateTime = toIsoString(event.event_date_time);
  if (eventDateTime <= input.nowUtcIso) {
    return { ok: false, reason: 'past_event' };
  }
  if (event.available_seats < input.quantity) {
    return { ok: false, reason: 'insufficient_seats' };
  }

  return { ok: true, event, eventDateTime, unitPrice: toMoneyNumber(event.ticket_price) };
}

export async function previewGeneralAdmissionCheckout(
  db: PostgresExecutor,
  input: {
    eventId: number;
    quantity: number;
    promoCode?: string | null;
    nowUtcIso: string;
  }
): Promise<PreviewResult> {
  const loaded = await loadGeneralAdmissionEvent(db, input);
  if (!loaded.ok) {
    return loaded;
  }

  const subtotal = Number((loaded.unitPrice * input.quantity).toFixed(2));
  const promo = await applyPromo(db, {
    promoCode: input.promoCode,
    eventId: input.eventId,
    subtotal,
    nowUtcIso: input.nowUtcIso,
  });
  if (!promo.ok) {
    return promo;
  }

  return {
    ok: true,
    preview: {
      eventId: input.eventId,
      holdId: null,
      admission: 'ga',
      quantity: input.quantity,
      eventName: loaded.event.name,
      venue: loaded.event.venue,
      eventDateTime: loaded.eventDateTime,
      category: loaded.event.category,
      coverImageUrl: loaded.event.cover_image_url?.trim() || null,
      seats: [],
      subtotal,
      discountAmount: promo.discountAmount,
      total: Number((subtotal - promo.discountAmount).toFixed(2)),
      currency: 'INR',
      promoCode: promo.promoCode,
      expiresAt: null,
    } satisfies CheckoutPreview,
  };
}

export async function processGeneralAdmissionCheckout(
  db: PostgresExecutor,
  input: {
    userId: number;
    eventId: number;
    quantity: number;
    promoCode?: string | null;
    method: DemoPaymentMethod;
    demoAccountId: string;
    idempotencyKey: string;
    nowUtcIso: string;
  }
): Promise<PayResult> {
  const notice = DEMO_CHECKOUT_NOTICE;

  if (!input.idempotencyKey.trim()) {
    return { ok: false, reason: 'invalid_account', notice };
  }

  const existingResult = await db.query<{
    id: number;
    booking_id: number | null;
    status: string;
    method: DemoPaymentMethod;
    amount: string | number;
    transaction_ref: string;
    idempotency_key: string;
    failure_reason: string | null;
  }>(
    `SELECT id, booking_id, status, method, amount, transaction_ref, idempotency_key, failure_reason
     FROM demo_payments
     WHERE idempotency_key = $1`,
    [input.idempotencyKey]
  );
  const existing = existingResult.rows[0];

  if (existing) {
    if (existing.status === 'succeeded' && existing.booking_id) {
      const bookingResult = await db.query<{
        id: number;
        user_id: number;
        event_id: number;
        ticket_count: number;
        total_price: string | number;
        booking_date: string | Date;
        status: 'confirmed';
      }>(
        `SELECT id, user_id, event_id, ticket_count, total_price, booking_date, status
         FROM bookings WHERE id = $1`,
        [existing.booking_id]
      );
      const booking = bookingResult.rows[0];
      return {
        ok: true,
        created: false,
        notice,
        booking: {
          id: booking.id,
          userId: booking.user_id,
          eventId: booking.event_id,
          ticketCount: booking.ticket_count,
          totalPrice: toMoneyNumber(booking.total_price),
          bookingDate: toIsoString(booking.booking_date),
          status: 'confirmed',
        },
        payment: {
          id: existing.id,
          status: 'succeeded',
          method: existing.method,
          amount: toMoneyNumber(existing.amount),
          currency: 'INR',
          transactionRef: existing.transaction_ref,
          idempotencyKey: existing.idempotency_key,
        },
      };
    }

    if (existing.status === 'failed' || existing.status === 'cancelled') {
      return {
        ok: false,
        reason: existing.status,
        notice,
        payment: {
          id: existing.id,
          status: existing.status,
          method: existing.method,
          amount: toMoneyNumber(existing.amount),
          currency: 'INR',
          transactionRef: existing.transaction_ref,
          idempotencyKey: existing.idempotency_key,
          failureReason: existing.failure_reason ?? undefined,
        },
      };
    }
  }

  const previewResult = await previewGeneralAdmissionCheckout(db, {
    eventId: input.eventId,
    quantity: input.quantity,
    promoCode: input.promoCode,
    nowUtcIso: input.nowUtcIso,
  });
  if (!previewResult.ok) {
    return { ok: false, reason: previewResult.reason, notice };
  }

  const preview = previewResult.preview;
  const account = resolveDemoAccount(input.demoAccountId);
  if (!account || account.method !== input.method) {
    return { ok: false, reason: 'invalid_account', notice };
  }

  if (preview.total === 0) {
    if (input.method !== 'free' || account.method !== 'free') {
      return { ok: false, reason: 'invalid_account', notice };
    }
  } else if (input.method === 'free' || account.method === 'free') {
    return { ok: false, reason: 'invalid_account', notice };
  }

  try {
    return await withTransaction(db, async (client) => {
      const reloaded = await loadGeneralAdmissionEvent(client, {
        eventId: input.eventId,
        quantity: input.quantity,
        nowUtcIso: input.nowUtcIso,
      });
      if (!reloaded.ok) {
        return { ok: false, reason: reloaded.reason, notice };
      }

      const transactionRef = createTransactionRef(new Date(input.nowUtcIso));
      const amount = preview.total;

      if (account.outcome === 'failure' || account.outcome === 'cancel') {
        const status = account.outcome === 'failure' ? 'failed' : 'cancelled';
        const insert = await client.query<{ id: number }>(
          `INSERT INTO demo_payments (
             booking_id, user_id, event_id, amount, currency, method, status,
             transaction_ref, idempotency_key, failure_reason, created_at, updated_at
           ) VALUES (NULL, $1, $2, $3, 'INR', $4, $5, $6, $7, $8, $9::timestamptz, $9::timestamptz)
           RETURNING id`,
          [
            input.userId,
            input.eventId,
            amount,
            input.method,
            status,
            transactionRef,
            input.idempotencyKey,
            status === 'failed'
              ? 'Demo payment declined by dummy account'
              : 'Demo payment cancelled by user',
            input.nowUtcIso,
          ]
        );

        return {
          ok: false,
          reason: status,
          notice,
          payment: {
            id: insert.rows[0].id,
            status,
            method: input.method,
            amount,
            currency: 'INR',
            transactionRef,
            idempotencyKey: input.idempotencyKey,
            failureReason:
              status === 'failed'
                ? 'Demo payment declined by dummy account'
                : 'Demo payment cancelled by user',
          },
        } satisfies PayResult;
      }

      const eventSeatUpdate = await client.query(
        `UPDATE events
         SET available_seats = available_seats - $1
         WHERE id = $2 AND available_seats >= $1 AND COALESCE(seating_mode, 'ga') <> 'reserved'`,
        [input.quantity, input.eventId]
      );
      if (eventSeatUpdate.rowCount === 0) {
        throw new Error('INSUFFICIENT_EVENT_SEATS');
      }

      const bookingInsert = await client.query<{ id: number }>(
        `INSERT INTO bookings (
           user_id, event_id, ticket_count, total_price, booking_date, status,
           hold_id, promo_code, discount_amount, payment_status, idempotency_key
         ) VALUES ($1, $2, $3, $4, $5, 'confirmed', NULL, $6, $7, 'succeeded', $8)
         RETURNING id`,
        [
          input.userId,
          input.eventId,
          input.quantity,
          amount,
          input.nowUtcIso,
          preview.promoCode,
          preview.discountAmount,
          input.idempotencyKey,
        ]
      );
      const bookingId = bookingInsert.rows[0].id;

      if (preview.promoCode) {
        await client.query(
          `UPDATE promo_codes SET redemption_count = redemption_count + 1 WHERE UPPER(code::text) = $1`,
          [preview.promoCode.toUpperCase()]
        );
      }

      const paymentMethod = input.method === 'free' || amount === 0 ? 'free' : input.method;
      const paymentInsert = await client.query<{ id: number }>(
        `INSERT INTO demo_payments (
           booking_id, user_id, event_id, amount, currency, method, status,
           transaction_ref, idempotency_key, failure_reason, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, 'INR', $5, 'succeeded', $6, $7, NULL, $8::timestamptz, $8::timestamptz)
         RETURNING id`,
        [
          bookingId,
          input.userId,
          input.eventId,
          amount,
          paymentMethod,
          transactionRef,
          input.idempotencyKey,
          input.nowUtcIso,
        ]
      );

      await issueTicketsForBooking(client, {
        bookingId,
        nowUtcIso: input.nowUtcIso,
        lines: Array.from({ length: input.quantity }, () => ({
          seatLabel: null,
          unitPrice: reloaded.unitPrice,
        })),
      });

      return {
        ok: true,
        created: true,
        notice,
        booking: {
          id: bookingId,
          userId: input.userId,
          eventId: input.eventId,
          ticketCount: input.quantity,
          totalPrice: amount,
          bookingDate: input.nowUtcIso,
          status: 'confirmed',
        },
        payment: {
          id: paymentInsert.rows[0].id,
          status: 'succeeded',
          method: paymentMethod,
          amount,
          currency: 'INR',
          transactionRef,
          idempotencyKey: input.idempotencyKey,
        },
      } satisfies PayResult;
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_EVENT_SEATS') {
      return { ok: false, reason: 'insufficient_seats', notice };
    }
    throw error;
  }
}
