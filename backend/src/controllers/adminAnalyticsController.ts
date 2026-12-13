import { Response } from 'express';
import {
  buildBookingsCsv,
  createPromo,
  deletePromo,
  getAdminAnalytics,
  listAdminBookings,
  listAdminPayments,
  listAdminReviews,
  listPromos,
  updatePromo,
} from '../db/adminAnalyticsRepository';
import { listAuditLogs, writeAuditLog } from '../db/auditRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { parsePositiveId } from '../utils/params';

function isDiscountType(value: unknown): value is 'percent' | 'flat' {
  return value === 'percent' || value === 'flat';
}

export function getAnalyticsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const payload = getAdminAnalytics();
    res.status(200).json(payload);
  } catch {
    res.status(500).json({ error: 'Failed to load analytics' });
  }
}

export function listPromosHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    res.status(200).json({ promos: listPromos() });
  } catch {
    res.status(500).json({ error: 'Failed to load promo codes' });
  }
}

export function createPromoHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const body = (req.body ?? {}) as {
    code?: unknown;
    description?: unknown;
    discountType?: unknown;
    discountValue?: unknown;
    eventId?: unknown;
    maxRedemptions?: unknown;
    isActive?: unknown;
    expiresAt?: unknown;
  };

  if (typeof body.code !== 'string' || !body.code.trim()) {
    res.status(400).json({ error: 'code is required' });
    return;
  }
  if (!isDiscountType(body.discountType)) {
    res.status(400).json({ error: 'discountType must be percent or flat' });
    return;
  }
  if (typeof body.discountValue !== 'number' || !Number.isFinite(body.discountValue) || body.discountValue <= 0) {
    res.status(400).json({ error: 'discountValue must be a positive number' });
    return;
  }

  try {
    const promo = createPromo({
      code: body.code,
      description: typeof body.description === 'string' ? body.description : null,
      discountType: body.discountType,
      discountValue: body.discountValue,
      eventId: typeof body.eventId === 'number' ? body.eventId : null,
      maxRedemptions: typeof body.maxRedemptions === 'number' ? body.maxRedemptions : null,
      isActive: body.isActive !== false,
      expiresAt: typeof body.expiresAt === 'string' ? body.expiresAt : null,
    });

    writeAuditLog({
      adminUserId: req.user.id,
      action: 'promo.create',
      entityType: 'promo',
      entityId: promo.id,
      details: { code: promo.code, discountType: promo.discountType, discountValue: promo.discountValue },
    });

    res.status(201).json({ promo });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/UNIQUE|unique/i.test(message)) {
      res.status(409).json({ error: 'Promo code already exists' });
      return;
    }
    res.status(500).json({ error: 'Failed to create promo code' });
  }
}

export function updatePromoHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const promoId = parsePositiveId(req.params.id);
  if (promoId === null) {
    res.status(400).json({ error: 'Invalid promo ID' });
    return;
  }

  const body = (req.body ?? {}) as {
    description?: unknown;
    discountValue?: unknown;
    maxRedemptions?: unknown;
    isActive?: unknown;
    expiresAt?: unknown;
    eventId?: unknown;
  };

  try {
    const promo = updatePromo(promoId, {
      description: typeof body.description === 'string' ? body.description : undefined,
      discountValue: typeof body.discountValue === 'number' ? body.discountValue : undefined,
      maxRedemptions:
        body.maxRedemptions === null
          ? null
          : typeof body.maxRedemptions === 'number'
            ? body.maxRedemptions
            : undefined,
      isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
      expiresAt:
        body.expiresAt === null
          ? null
          : typeof body.expiresAt === 'string'
            ? body.expiresAt
            : undefined,
      eventId:
        body.eventId === null
          ? null
          : typeof body.eventId === 'number'
            ? body.eventId
            : undefined,
    });
    if (!promo) {
      res.status(404).json({ error: 'Promo code not found' });
      return;
    }

    writeAuditLog({
      adminUserId: req.user.id,
      action: 'promo.update',
      entityType: 'promo',
      entityId: promo.id,
      details: { code: promo.code, isActive: promo.isActive },
    });

    res.status(200).json({ promo });
  } catch {
    res.status(500).json({ error: 'Failed to update promo code' });
  }
}

export function deletePromoHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const promoId = parsePositiveId(req.params.id);
  if (promoId === null) {
    res.status(400).json({ error: 'Invalid promo ID' });
    return;
  }

  try {
    const deleted = deletePromo(promoId);
    if (!deleted) {
      res.status(404).json({ error: 'Promo code not found' });
      return;
    }

    writeAuditLog({
      adminUserId: req.user.id,
      action: 'promo.delete',
      entityType: 'promo',
      entityId: promoId,
    });

    res.status(200).json({ deleted: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete promo code' });
  }
}

export function listAdminBookingsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    res.status(200).json({ bookings: listAdminBookings() });
  } catch {
    res.status(500).json({ error: 'Failed to load bookings' });
  }
}

export function listAdminPaymentsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    res.status(200).json({ payments: listAdminPayments() });
  } catch {
    res.status(500).json({ error: 'Failed to load payments' });
  }
}

export function listAdminReviewsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    res.status(200).json({ reviews: listAdminReviews(status) });
  } catch {
    res.status(500).json({ error: 'Failed to load reviews' });
  }
}

export function listAuditLogsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    res.status(200).json({ logs: listAuditLogs() });
  } catch {
    res.status(500).json({ error: 'Failed to load audit logs' });
  }
}

export function exportReportHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const type = typeof req.query.type === 'string' ? req.query.type : 'bookings';
  if (type !== 'bookings') {
    res.status(400).json({ error: 'type must be bookings' });
    return;
  }

  try {
    const csv = buildBookingsCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="eventhub-bookings.csv"');
    res.status(200).send(csv);
  } catch {
    res.status(500).json({ error: 'Failed to export report' });
  }
}
