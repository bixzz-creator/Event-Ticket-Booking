import { getDatabase } from './database';
import { releaseExpiredHolds } from './seatingRepository';
import { issueTicketsForBooking } from './ticketRepository';
import {
  createTransactionRef,
  DEMO_CHECKOUT_NOTICE,
  resolveDemoAccount,
  type DemoPaymentMethod,
} from '../services/demoPayments';

export interface CheckoutSeatLine {
  seatId: number;
  label: string;
  categoryCode: string;
  categoryName: string;
  unitPrice: number;
}

export interface CheckoutPreview {
  eventId: number;
  holdId: number | null;
  admission: 'ga' | 'reserved';
  quantity: number;
  eventName: string;
  venue: string;
  eventDateTime: string;
  category: string;
  coverImageUrl: string | null;
  seats: CheckoutSeatLine[];
  subtotal: number;
  discountAmount: number;
  total: number;
  currency: 'INR';
  promoCode: string | null;
  expiresAt: string | null;
}

export type CheckoutFailureReason =
  | 'not_found'
  | 'forbidden'
  | 'expired'
  | 'invalid_promo'
  | 'invalid_account'
  | 'invalid_quantity'
  | 'insufficient_seats'
  | 'reserved_seating_required'
  | 'past_event'
  | 'failed'
  | 'cancelled';

export type PreviewResult =
  | { ok: true; preview: CheckoutPreview }
  | { ok: false; reason: Exclude<CheckoutFailureReason, 'invalid_account' | 'failed' | 'cancelled'> };

function loadActiveHold(input: { holdId: number; userId: number; eventId: number; nowUtcIso: string }) {
  releaseExpiredHolds(input.nowUtcIso);
  const db = getDatabase();
  const hold = db
    .prepare(
      `SELECT id, user_id, event_id, status, expires_at
       FROM seat_holds
       WHERE id = ?`
    )
    .get(input.holdId) as
    | { id: number; user_id: number; event_id: number; status: string; expires_at: string }
    | undefined;

  if (!hold || hold.event_id !== input.eventId) {
    return { ok: false as const, reason: 'not_found' as const };
  }
  if (hold.user_id !== input.userId) {
    return { ok: false as const, reason: 'forbidden' as const };
  }
  if (hold.status !== 'active' || hold.expires_at <= input.nowUtcIso) {
    return { ok: false as const, reason: 'expired' as const };
  }

  const event = db
    .prepare(
      `SELECT id, name, venue, category, event_date_time, cover_image_url FROM events WHERE id = ?`
    )
    .get(input.eventId) as
    | {
        id: number;
        name: string;
        venue: string;
        category: string;
        event_date_time: string;
        cover_image_url: string | null;
      }
    | undefined;
  if (!event) {
    return { ok: false as const, reason: 'not_found' as const };
  }

  const seats = db
    .prepare(
      `SELECT s.id AS seat_id, s.section, s.row_label, s.seat_number,
              c.code AS category_code, c.name AS category_name, c.price AS unit_price,
              shi.ticket_category_id
       FROM seat_hold_items shi
       JOIN seats s ON s.id = shi.seat_id
       JOIN ticket_categories c ON c.id = shi.ticket_category_id
       WHERE shi.hold_id = ?
       ORDER BY c.sort_order ASC, s.section ASC, s.row_label ASC, s.seat_number ASC`
    )
    .all(input.holdId) as Array<{
    seat_id: number;
    section: string;
    row_label: string;
    seat_number: string;
    category_code: string;
    category_name: string;
    unit_price: number;
    ticket_category_id: number;
  }>;

  if (!seats.length) {
    return { ok: false as const, reason: 'expired' as const };
  }

  return { ok: true as const, hold, event, seats };
}

function applyPromo(input: {
  promoCode: string | null | undefined;
  eventId: number;
  subtotal: number;
  nowUtcIso: string;
}):
  | { ok: true; promoCode: string | null; discountAmount: number }
  | { ok: false; reason: 'invalid_promo' } {
  if (!input.promoCode || !input.promoCode.trim()) {
    return { ok: true, promoCode: null, discountAmount: 0 };
  }

  const code = input.promoCode.trim().toUpperCase();
  const promo = getDatabase()
    .prepare(
      `SELECT code, discount_type, discount_value, event_id, max_redemptions, redemption_count,
              is_active, expires_at
       FROM promo_codes
       WHERE UPPER(code) = ?`
    )
    .get(code) as
    | {
        code: string;
        discount_type: 'percent' | 'flat';
        discount_value: number;
        event_id: number | null;
        max_redemptions: number | null;
        redemption_count: number;
        is_active: number;
        expires_at: string | null;
      }
    | undefined;

  if (!promo || !promo.is_active) {
    return { ok: false, reason: 'invalid_promo' };
  }
  if (promo.event_id != null && promo.event_id !== input.eventId) {
    return { ok: false, reason: 'invalid_promo' };
  }
  if (promo.expires_at && promo.expires_at <= input.nowUtcIso) {
    return { ok: false, reason: 'invalid_promo' };
  }
  if (promo.max_redemptions != null && promo.redemption_count >= promo.max_redemptions) {
    return { ok: false, reason: 'invalid_promo' };
  }

  let discountAmount =
    promo.discount_type === 'percent'
      ? Number(((input.subtotal * Number(promo.discount_value)) / 100).toFixed(2))
      : Number(promo.discount_value);
  discountAmount = Math.min(discountAmount, input.subtotal);

  return { ok: true, promoCode: promo.code, discountAmount };
}

export function previewCheckout(input: {
  userId: number;
  eventId: number;
  holdId: number;
  promoCode?: string | null;
  nowUtcIso: string;
}): PreviewResult {
  const loaded = loadActiveHold(input);
  if (!loaded.ok) {
    return loaded;
  }

  const seats: CheckoutSeatLine[] = loaded.seats.map((seat) => ({
    seatId: seat.seat_id,
    label: `${seat.section}-${seat.row_label}${seat.seat_number}`,
    categoryCode: seat.category_code,
    categoryName: seat.category_name,
    unitPrice: Number(seat.unit_price),
  }));
  const subtotal = Number(seats.reduce((sum, seat) => sum + seat.unitPrice, 0).toFixed(2));
  const promo = applyPromo({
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
    },
  };
}

type GeneralAdmissionEvent = {
  id: number;
  name: string;
  venue: string;
  category: string;
  event_date_time: string;
  ticket_price: number;
  available_seats: number;
  seating_mode: string | null;
  cover_image_url: string | null;
};

function loadGeneralAdmissionEvent(input: {
  eventId: number;
  quantity: number;
  nowUtcIso: string;
}):
  | { ok: true; event: GeneralAdmissionEvent }
  | { ok: false; reason: 'not_found' | 'invalid_quantity' | 'reserved_seating_required' | 'past_event' | 'insufficient_seats' } {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return { ok: false, reason: 'invalid_quantity' };
  }

  const event = getDatabase()
    .prepare(
      `SELECT id, name, venue, category, event_date_time, ticket_price, available_seats, seating_mode, cover_image_url
       FROM events WHERE id = ?`
    )
    .get(input.eventId) as GeneralAdmissionEvent | undefined;

  if (!event) {
    return { ok: false, reason: 'not_found' };
  }
  if (event.seating_mode === 'reserved') {
    return { ok: false, reason: 'reserved_seating_required' };
  }
  if (event.event_date_time <= input.nowUtcIso) {
    return { ok: false, reason: 'past_event' };
  }
  if (event.available_seats < input.quantity) {
    return { ok: false, reason: 'insufficient_seats' };
  }

  return { ok: true, event };
}

export function previewGeneralAdmissionCheckout(input: {
  eventId: number;
  quantity: number;
  promoCode?: string | null;
  nowUtcIso: string;
}): PreviewResult {
  const loaded = loadGeneralAdmissionEvent(input);
  if (!loaded.ok) {
    return loaded;
  }

  const unitPrice = Number(loaded.event.ticket_price);
  const subtotal = Number((unitPrice * input.quantity).toFixed(2));
  const promo = applyPromo({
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
      eventDateTime: loaded.event.event_date_time,
      category: loaded.event.category,
      coverImageUrl: loaded.event.cover_image_url?.trim() || null,
      seats: [],
      subtotal,
      discountAmount: promo.discountAmount,
      total: Number((subtotal - promo.discountAmount).toFixed(2)),
      currency: 'INR',
      promoCode: promo.promoCode,
      expiresAt: null,
    },
  };
}

export type PayResult =
  | {
      ok: true;
      created: boolean;
      notice: string;
      booking: {
        id: number;
        userId: number;
        eventId: number;
        ticketCount: number;
        totalPrice: number;
        bookingDate: string;
        status: 'confirmed';
      };
      payment: {
        id: number;
        status: 'succeeded';
        method: DemoPaymentMethod;
        amount: number;
        currency: 'INR';
        transactionRef: string;
        idempotencyKey: string;
      };
    }
  | {
      ok: false;
      reason: CheckoutFailureReason;
      payment?: {
        id: number;
        status: 'failed' | 'cancelled';
        method: DemoPaymentMethod;
        amount: number;
        currency: 'INR';
        transactionRef: string;
        idempotencyKey: string;
        failureReason?: string;
      };
      notice: string;
    };

export function processDemoCheckout(input: {
  userId: number;
  eventId: number;
  holdId: number;
  promoCode?: string | null;
  method: DemoPaymentMethod;
  demoAccountId: string;
  idempotencyKey: string;
  nowUtcIso: string;
}): PayResult {
  const db = getDatabase();
  const notice = DEMO_CHECKOUT_NOTICE;

  if (!input.idempotencyKey.trim()) {
    return { ok: false, reason: 'invalid_account', notice };
  }

  const existing = db
    .prepare(
      `SELECT id, booking_id, status, method, amount, transaction_ref, idempotency_key, failure_reason
       FROM demo_payments
       WHERE idempotency_key = ?`
    )
    .get(input.idempotencyKey) as
    | {
        id: number;
        booking_id: number | null;
        status: string;
        method: DemoPaymentMethod;
        amount: number;
        transaction_ref: string;
        idempotency_key: string;
        failure_reason: string | null;
      }
    | undefined;

  if (existing) {
    if (existing.status === 'succeeded' && existing.booking_id) {
      const booking = db
        .prepare(
          `SELECT id, user_id, event_id, ticket_count, total_price, booking_date, status
           FROM bookings WHERE id = ?`
        )
        .get(existing.booking_id) as {
        id: number;
        user_id: number;
        event_id: number;
        ticket_count: number;
        total_price: number;
        booking_date: string;
        status: 'confirmed';
      };
      return {
        ok: true,
        created: false,
        notice,
        booking: {
          id: booking.id,
          userId: booking.user_id,
          eventId: booking.event_id,
          ticketCount: booking.ticket_count,
          totalPrice: Number(booking.total_price),
          bookingDate: booking.booking_date,
          status: 'confirmed',
        },
        payment: {
          id: existing.id,
          status: 'succeeded',
          method: existing.method,
          amount: Number(existing.amount),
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
          amount: Number(existing.amount),
          currency: 'INR',
          transactionRef: existing.transaction_ref,
          idempotencyKey: existing.idempotency_key,
          failureReason: existing.failure_reason ?? undefined,
        },
      };
    }
  }

  const previewResult = previewCheckout({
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

  const run = db.transaction((): PayResult => {
    // Re-validate hold inside transaction
    const reloaded = loadActiveHold(input);
    if (!reloaded.ok) {
      return { ok: false, reason: reloaded.reason, notice };
    }

    const transactionRef = createTransactionRef(new Date(input.nowUtcIso));
    const amount = preview.total;

    if (account.outcome === 'failure' || account.outcome === 'cancel') {
      const status = account.outcome === 'failure' ? 'failed' : 'cancelled';
      const insert = db
        .prepare(
          `INSERT INTO demo_payments (
             booking_id, user_id, event_id, amount, currency, method, status,
             transaction_ref, idempotency_key, failure_reason, created_at, updated_at
           ) VALUES (NULL, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.userId,
          input.eventId,
          amount,
          input.method,
          status,
          transactionRef,
          input.idempotencyKey,
          status === 'failed' ? 'Demo payment declined by dummy account' : 'Demo payment cancelled by user',
          input.nowUtcIso,
          input.nowUtcIso
        );

      return {
        ok: false,
        reason: status,
        notice,
        payment: {
          id: Number(insert.lastInsertRowid),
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
      };
    }

    const bookingInsert = db
      .prepare(
        `INSERT INTO bookings (
           user_id, event_id, ticket_count, total_price, booking_date, status,
           hold_id, promo_code, discount_amount, payment_status, idempotency_key
         ) VALUES (?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, 'succeeded', ?)`
      )
      .run(
        input.userId,
        input.eventId,
        preview.seats.length,
        amount,
        input.nowUtcIso,
        input.holdId,
        preview.promoCode,
        preview.discountAmount,
        input.idempotencyKey
      );
    const bookingId = Number(bookingInsert.lastInsertRowid);

    for (const seat of reloaded.seats) {
      db.prepare(
        `UPDATE seats SET status = 'booked' WHERE id = ? AND status = 'held'`
      ).run(seat.seat_id);
      db.prepare(
        `INSERT INTO booking_seats (booking_id, seat_id, ticket_category_id, unit_price)
         VALUES (?, ?, ?, ?)`
      ).run(bookingId, seat.seat_id, seat.ticket_category_id, Number(seat.unit_price));
    }

    const seatUpdate = db
      .prepare(
        `UPDATE events
         SET available_seats = available_seats - ?
         WHERE id = ? AND available_seats >= ?`
      )
      .run(preview.seats.length, input.eventId, preview.seats.length);
    if (seatUpdate.changes === 0) {
      throw new Error('INSUFFICIENT_EVENT_SEATS');
    }

    db.prepare(
      `UPDATE seat_holds SET status = 'converted' WHERE id = ? AND status = 'active'`
    ).run(input.holdId);

    if (preview.promoCode) {
      db.prepare(
        `UPDATE promo_codes SET redemption_count = redemption_count + 1 WHERE UPPER(code) = ?`
      ).run(preview.promoCode.toUpperCase());
    }

    const paymentInsert = db
      .prepare(
        `INSERT INTO demo_payments (
           booking_id, user_id, event_id, amount, currency, method, status,
           transaction_ref, idempotency_key, failure_reason, created_at, updated_at
         ) VALUES (?, ?, ?, ?, 'INR', ?, 'succeeded', ?, ?, NULL, ?, ?)`
      )
      .run(
        bookingId,
        input.userId,
        input.eventId,
        amount,
        input.method === 'free' || amount === 0 ? 'free' : input.method,
        transactionRef,
        input.idempotencyKey,
        input.nowUtcIso,
        input.nowUtcIso
      );

    issueTicketsForBooking(db, {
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
        id: Number(paymentInsert.lastInsertRowid),
        status: 'succeeded',
        method: amount === 0 ? 'free' : input.method,
        amount,
        currency: 'INR',
        transactionRef,
        idempotencyKey: input.idempotencyKey,
      },
    };
  });

  try {
    return run.immediate();
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_EVENT_SEATS') {
      return { ok: false, reason: 'expired', notice };
    }
    throw error;
  }
}

export function processGeneralAdmissionCheckout(input: {
  userId: number;
  eventId: number;
  quantity: number;
  promoCode?: string | null;
  method: DemoPaymentMethod;
  demoAccountId: string;
  idempotencyKey: string;
  nowUtcIso: string;
}): PayResult {
  const db = getDatabase();
  const notice = DEMO_CHECKOUT_NOTICE;

  if (!input.idempotencyKey.trim()) {
    return { ok: false, reason: 'invalid_account', notice };
  }

  const existing = db
    .prepare(
      `SELECT id, booking_id, status, method, amount, transaction_ref, idempotency_key, failure_reason
       FROM demo_payments
       WHERE idempotency_key = ?`
    )
    .get(input.idempotencyKey) as
    | {
        id: number;
        booking_id: number | null;
        status: string;
        method: DemoPaymentMethod;
        amount: number;
        transaction_ref: string;
        idempotency_key: string;
        failure_reason: string | null;
      }
    | undefined;

  if (existing) {
    if (existing.status === 'succeeded' && existing.booking_id) {
      const booking = db
        .prepare(
          `SELECT id, user_id, event_id, ticket_count, total_price, booking_date, status
           FROM bookings WHERE id = ?`
        )
        .get(existing.booking_id) as {
        id: number;
        user_id: number;
        event_id: number;
        ticket_count: number;
        total_price: number;
        booking_date: string;
        status: 'confirmed';
      };
      return {
        ok: true,
        created: false,
        notice,
        booking: {
          id: booking.id,
          userId: booking.user_id,
          eventId: booking.event_id,
          ticketCount: booking.ticket_count,
          totalPrice: Number(booking.total_price),
          bookingDate: booking.booking_date,
          status: 'confirmed',
        },
        payment: {
          id: existing.id,
          status: 'succeeded',
          method: existing.method,
          amount: Number(existing.amount),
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
          amount: Number(existing.amount),
          currency: 'INR',
          transactionRef: existing.transaction_ref,
          idempotencyKey: existing.idempotency_key,
          failureReason: existing.failure_reason ?? undefined,
        },
      };
    }
  }

  const previewResult = previewGeneralAdmissionCheckout({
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

  const run = db.transaction((): PayResult => {
    const reloaded = loadGeneralAdmissionEvent({
      eventId: input.eventId,
      quantity: input.quantity,
      nowUtcIso: input.nowUtcIso,
    });
    if (!reloaded.ok) {
      return { ok: false, reason: reloaded.reason, notice };
    }

    const transactionRef = createTransactionRef(new Date(input.nowUtcIso));
    const amount = preview.total;
    const unitPrice = Number(reloaded.event.ticket_price);

    if (account.outcome === 'failure' || account.outcome === 'cancel') {
      const status = account.outcome === 'failure' ? 'failed' : 'cancelled';
      const insert = db
        .prepare(
          `INSERT INTO demo_payments (
             booking_id, user_id, event_id, amount, currency, method, status,
             transaction_ref, idempotency_key, failure_reason, created_at, updated_at
           ) VALUES (NULL, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.userId,
          input.eventId,
          amount,
          input.method,
          status,
          transactionRef,
          input.idempotencyKey,
          status === 'failed' ? 'Demo payment declined by dummy account' : 'Demo payment cancelled by user',
          input.nowUtcIso,
          input.nowUtcIso
        );

      return {
        ok: false,
        reason: status,
        notice,
        payment: {
          id: Number(insert.lastInsertRowid),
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
      };
    }

    const seatUpdate = db
      .prepare(
        `UPDATE events
         SET available_seats = available_seats - ?
         WHERE id = ? AND available_seats >= ? AND COALESCE(seating_mode, 'ga') != 'reserved'`
      )
      .run(input.quantity, input.eventId, input.quantity);
    if (seatUpdate.changes === 0) {
      throw new Error('INSUFFICIENT_EVENT_SEATS');
    }

    const bookingInsert = db
      .prepare(
        `INSERT INTO bookings (
           user_id, event_id, ticket_count, total_price, booking_date, status,
           hold_id, promo_code, discount_amount, payment_status, idempotency_key
         ) VALUES (?, ?, ?, ?, ?, 'confirmed', NULL, ?, ?, 'succeeded', ?)`
      )
      .run(
        input.userId,
        input.eventId,
        input.quantity,
        amount,
        input.nowUtcIso,
        preview.promoCode,
        preview.discountAmount,
        input.idempotencyKey
      );
    const bookingId = Number(bookingInsert.lastInsertRowid);

    if (preview.promoCode) {
      db.prepare(
        `UPDATE promo_codes SET redemption_count = redemption_count + 1 WHERE UPPER(code) = ?`
      ).run(preview.promoCode.toUpperCase());
    }

    const paymentInsert = db
      .prepare(
        `INSERT INTO demo_payments (
           booking_id, user_id, event_id, amount, currency, method, status,
           transaction_ref, idempotency_key, failure_reason, created_at, updated_at
         ) VALUES (?, ?, ?, ?, 'INR', ?, 'succeeded', ?, ?, NULL, ?, ?)`
      )
      .run(
        bookingId,
        input.userId,
        input.eventId,
        amount,
        input.method === 'free' || amount === 0 ? 'free' : input.method,
        transactionRef,
        input.idempotencyKey,
        input.nowUtcIso,
        input.nowUtcIso
      );

    issueTicketsForBooking(db, {
      bookingId,
      nowUtcIso: input.nowUtcIso,
      lines: Array.from({ length: input.quantity }, () => ({
        seatLabel: null,
        unitPrice,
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
        id: Number(paymentInsert.lastInsertRowid),
        status: 'succeeded',
        method: amount === 0 ? 'free' : input.method,
        amount,
        currency: 'INR',
        transactionRef,
        idempotencyKey: input.idempotencyKey,
      },
    };
  });

  try {
    return run.immediate();
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_EVENT_SEATS') {
      return { ok: false, reason: 'insufficient_seats', notice };
    }
    throw error;
  }
}
