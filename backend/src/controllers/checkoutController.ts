import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import {
  previewCheckout,
  previewGeneralAdmissionCheckout,
  processDemoCheckout,
  processGeneralAdmissionCheckout,
  type CheckoutFailureReason,
  type PayResult,
  type PreviewResult,
} from '../db/checkoutRepository';
import { findEventById } from '../db/eventRepository';
import { createNotificationWithDelivery } from '../db/notificationRepository';
import { listDemoPaymentMethods, type DemoPaymentMethod } from '../services/demoPayments';

export function listDemoMethodsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  res.status(200).json(listDemoPaymentMethods());
}

export function previewCheckoutHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const body = (req.body ?? {}) as {
    eventId?: unknown;
    holdId?: unknown;
    quantity?: unknown;
    promoCode?: unknown;
  };
  const target = readCheckoutTarget(body);
  if (!target.ok) {
    res.status(400).json({ error: target.error });
    return;
  }

  try {
    const promoCode = typeof body.promoCode === 'string' ? body.promoCode : null;
    const nowUtcIso = new Date().toISOString();
    const result: PreviewResult =
      target.mode === 'hold'
        ? previewCheckout({
            userId: req.user.id,
            eventId: target.eventId,
            holdId: target.holdId,
            promoCode,
            nowUtcIso,
          })
        : previewGeneralAdmissionCheckout({
            eventId: target.eventId,
            quantity: target.quantity,
            promoCode,
            nowUtcIso,
          });

    if (!result.ok) {
      sendCheckoutFailure(res, result.reason);
      return;
    }

    res.status(200).json(result.preview);
  } catch {
    res.status(500).json({ error: 'Failed to preview checkout' });
  }
}

export function payCheckoutHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const body = (req.body ?? {}) as {
    eventId?: unknown;
    holdId?: unknown;
    quantity?: unknown;
    promoCode?: unknown;
    method?: unknown;
    demoAccountId?: unknown;
    idempotencyKey?: unknown;
  };
  const target = readCheckoutTarget(body);

  if (
    !target.ok ||
    typeof body.method !== 'string' ||
    typeof body.demoAccountId !== 'string' ||
    typeof body.idempotencyKey !== 'string'
  ) {
    res.status(400).json({
      error: 'eventId, holdId or quantity, method, demoAccountId and idempotencyKey are required',
    });
    return;
  }

  const method = body.method as DemoPaymentMethod;

  try {
    const promoCode = typeof body.promoCode === 'string' ? body.promoCode : null;
    const nowUtcIso = new Date().toISOString();
    const result: PayResult =
      target.mode === 'hold'
        ? processDemoCheckout({
            userId: req.user.id,
            eventId: target.eventId,
            holdId: target.holdId,
            promoCode,
            method,
            demoAccountId: body.demoAccountId,
            idempotencyKey: body.idempotencyKey,
            nowUtcIso,
          })
        : processGeneralAdmissionCheckout({
            userId: req.user.id,
            eventId: target.eventId,
            quantity: target.quantity,
            promoCode,
            method,
            demoAccountId: body.demoAccountId,
            idempotencyKey: body.idempotencyKey,
            nowUtcIso,
          });

    if (!result.ok) {
      if (result.reason === 'failed') {
        res.status(402).json({
          error: result.payment?.failureReason ?? 'Demo payment declined by dummy account',
          payment: result.payment,
          notice: result.notice,
        });
        return;
      }
      if (result.reason === 'cancelled') {
        res.status(409).json({
          error: result.payment?.failureReason ?? 'Demo payment cancelled by user',
          payment: result.payment,
          notice: result.notice,
        });
        return;
      }
      sendCheckoutFailure(res, result.reason, result.notice);
      return;
    }

    if (result.created) {
      const event = findEventById(result.booking.eventId);
      createNotificationWithDelivery({
        userId: req.user.id,
        type: 'payment_success',
        bookingId: result.booking.id,
        eventName: event?.name,
        amount: result.payment.amount,
        metadata: { paymentId: result.payment.id },
      });
    }

    res.status(result.created ? 201 : 200).json({
      booking: result.booking,
      payment: result.payment,
      notice: result.notice,
    });
  } catch {
    res.status(500).json({ error: 'Failed to process demo checkout' });
  }
}

type CheckoutTarget =
  | { ok: true; mode: 'hold'; eventId: number; holdId: number }
  | { ok: true; mode: 'ga'; eventId: number; quantity: number }
  | { ok: false; error: string };

export function readCheckoutTarget(body: {
  eventId?: unknown;
  holdId?: unknown;
  quantity?: unknown;
}): CheckoutTarget {
  if (typeof body.eventId !== 'number' || !Number.isInteger(body.eventId) || body.eventId <= 0) {
    return { ok: false, error: 'eventId and either holdId or quantity are required' };
  }

  const hasHold = typeof body.holdId === 'number';
  const hasQuantity = typeof body.quantity === 'number';
  if (hasHold && hasQuantity) {
    return { ok: false, error: 'Provide either holdId or quantity, not both' };
  }
  if (hasHold) {
    const holdId = body.holdId as number;
    if (!Number.isInteger(holdId) || holdId <= 0) {
      return { ok: false, error: 'eventId and either holdId or quantity are required' };
    }
    return { ok: true, mode: 'hold', eventId: body.eventId, holdId };
  }
  if (hasQuantity) {
    const quantity = body.quantity as number;
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return { ok: false, error: 'quantity must be a positive integer' };
    }
    return { ok: true, mode: 'ga', eventId: body.eventId, quantity };
  }

  return { ok: false, error: 'eventId and either holdId or quantity are required' };
}

export function sendCheckoutFailure(
  res: Response,
  reason: CheckoutFailureReason,
  notice?: string
): void {
  const withNotice = (error: string, status: number) => {
    res.status(status).json(notice ? { error, notice } : { error });
  };

  if (reason === 'forbidden') {
    withNotice('Hold does not belong to the current user', 403);
    return;
  }
  if (reason === 'invalid_promo') {
    withNotice('Invalid or expired promo code', 400);
    return;
  }
  if (reason === 'invalid_account') {
    withNotice('Invalid demo payment account', 400);
    return;
  }
  if (reason === 'invalid_quantity') {
    withNotice('quantity must be a positive integer', 400);
    return;
  }
  if (reason === 'expired') {
    withNotice('Seat hold has expired', 409);
    return;
  }
  if (reason === 'insufficient_seats') {
    withNotice('Not enough available seats for this event', 409);
    return;
  }
  if (reason === 'reserved_seating_required') {
    withNotice('Reserved seating events require seat selection and checkout', 409);
    return;
  }
  if (reason === 'past_event') {
    withNotice('Cannot book tickets for a past event', 400);
    return;
  }
  if (reason === 'failed' || reason === 'cancelled') {
    withNotice(
      reason === 'failed' ? 'Demo payment declined by dummy account' : 'Demo payment cancelled by user',
      reason === 'failed' ? 402 : 409
    );
    return;
  }
  withNotice('Hold or event not found', 404);
}
