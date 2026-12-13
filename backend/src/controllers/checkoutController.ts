import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { previewCheckout, processDemoCheckout } from '../db/checkoutRepository';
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
    promoCode?: unknown;
  };

  if (typeof body.eventId !== 'number' || typeof body.holdId !== 'number') {
    res.status(400).json({ error: 'eventId and holdId are required' });
    return;
  }

  try {
    const result = previewCheckout({
      userId: req.user.id,
      eventId: body.eventId,
      holdId: body.holdId,
      promoCode: typeof body.promoCode === 'string' ? body.promoCode : null,
      nowUtcIso: new Date().toISOString(),
    });

    if (!result.ok) {
      if (result.reason === 'forbidden') {
        res.status(403).json({ error: 'Hold does not belong to the current user' });
        return;
      }
      if (result.reason === 'invalid_promo') {
        res.status(400).json({ error: 'Invalid or expired promo code' });
        return;
      }
      if (result.reason === 'expired') {
        res.status(409).json({ error: 'Seat hold has expired' });
        return;
      }
      res.status(404).json({ error: 'Hold or event not found' });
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
    promoCode?: unknown;
    method?: unknown;
    demoAccountId?: unknown;
    idempotencyKey?: unknown;
  };

  if (
    typeof body.eventId !== 'number' ||
    typeof body.holdId !== 'number' ||
    typeof body.method !== 'string' ||
    typeof body.demoAccountId !== 'string' ||
    typeof body.idempotencyKey !== 'string'
  ) {
    res.status(400).json({
      error: 'eventId, holdId, method, demoAccountId and idempotencyKey are required',
    });
    return;
  }

  const method = body.method as DemoPaymentMethod;

  try {
    const result = processDemoCheckout({
      userId: req.user.id,
      eventId: body.eventId,
      holdId: body.holdId,
      promoCode: typeof body.promoCode === 'string' ? body.promoCode : null,
      method,
      demoAccountId: body.demoAccountId,
      idempotencyKey: body.idempotencyKey,
      nowUtcIso: new Date().toISOString(),
    });

    if (!result.ok) {
      if (result.reason === 'failed') {
        res.status(402).json({ payment: result.payment, notice: result.notice });
        return;
      }
      if (result.reason === 'cancelled') {
        res.status(409).json({ payment: result.payment, notice: result.notice });
        return;
      }
      if (result.reason === 'forbidden') {
        res.status(403).json({ error: 'Hold does not belong to the current user', notice: result.notice });
        return;
      }
      if (result.reason === 'invalid_promo') {
        res.status(400).json({ error: 'Invalid or expired promo code', notice: result.notice });
        return;
      }
      if (result.reason === 'invalid_account') {
        res.status(400).json({ error: 'Invalid demo payment account', notice: result.notice });
        return;
      }
      if (result.reason === 'expired') {
        res.status(409).json({ error: 'Seat hold has expired', notice: result.notice });
        return;
      }
      res.status(404).json({ error: 'Hold or event not found', notice: result.notice });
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
