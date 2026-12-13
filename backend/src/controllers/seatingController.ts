import { Response } from 'express';
import { writeAuditLog } from '../db/auditRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import {
  createSeatHold,
  listEventSeats,
  listTicketCategories,
  releaseExpiredHolds,
  releaseHoldForUser,
  upsertEventSeating,
  type CategoryInput,
  type SeatInput,
  type SeatingMode,
} from '../db/seatingRepository';
import { parsePositiveId } from '../utils/params';

export function listCategoriesHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  try {
    const categories = listTicketCategories(eventId);
    res.status(200).json({ categories });
  } catch {
    res.status(500).json({ error: 'Failed to load ticket categories' });
  }
}

export function listSeatsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  try {
    const layout = listEventSeats(eventId);
    res.status(200).json(layout);
  } catch (error) {
    if (error instanceof Error && error.message === 'EVENT_NOT_FOUND') {
      res.status(404).json({ error: 'Event not found' });
      return;
    }
    res.status(500).json({ error: 'Failed to load seating layout' });
  }
}

export function upsertSeatingHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  const body = (req.body ?? {}) as {
    seatingMode?: SeatingMode;
    categories?: CategoryInput[];
    seats?: SeatInput[];
    layoutConfig?: unknown;
  };

  if (body.seatingMode !== 'ga' && body.seatingMode !== 'reserved') {
    res.status(400).json({ error: 'seatingMode must be ga or reserved' });
    return;
  }

  if (!Array.isArray(body.categories) || !Array.isArray(body.seats)) {
    res.status(400).json({ error: 'categories and seats arrays are required' });
    return;
  }

  try {
    const result = upsertEventSeating({
      eventId,
      seatingMode: body.seatingMode,
      categories: body.categories,
      seats: body.seats,
      layoutConfig: body.layoutConfig,
    });

    if (!result.ok) {
      if (result.reason === 'not_found') {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      if (result.reason === 'has_bookings') {
        res.status(409).json({ error: 'Cannot replace seating layout after seat bookings exist' });
        return;
      }
      res.status(400).json({ error: 'Invalid seating configuration' });
      return;
    }

    writeAuditLog({
      adminUserId: req.user.id,
      action: 'seating.upsert',
      entityType: 'event',
      entityId: eventId,
      details: {
        seatingMode: body.seatingMode,
        seatCount: result.seatCount,
      },
    });

    res.status(200).json({
      seatingMode: body.seatingMode,
      categories: result.categories,
      seatCount: result.seatCount,
    });
  } catch {
    res.status(500).json({ error: 'Failed to save seating layout' });
  }
}

export function createHoldHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  const seatIds = (req.body ?? {}).seatIds;
  if (!Array.isArray(seatIds) || seatIds.some((id) => typeof id !== 'number' || !Number.isInteger(id))) {
    res.status(400).json({ error: 'seatIds must be an array of integers' });
    return;
  }

  try {
    const result = createSeatHold({
      userId: req.user.id,
      eventId,
      seatIds,
      nowUtcIso: new Date().toISOString(),
    });

    if (!result.ok) {
      if (result.reason === 'not_found') {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      if (result.reason === 'not_reserved') {
        res.status(400).json({ error: 'Event does not use reserved seating' });
        return;
      }
      if (result.reason === 'unavailable') {
        res.status(409).json({ error: 'One or more seats are no longer available' });
        return;
      }
      res.status(400).json({ error: 'Invalid seat selection' });
      return;
    }

    res.status(201).json({ hold: result.hold });
  } catch {
    res.status(500).json({ error: 'Failed to create seat hold' });
  }
}

export function releaseExpiredHoldsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  try {
    const releasedCount = releaseExpiredHolds(new Date().toISOString());
    res.status(200).json({ releasedCount, eventId });
  } catch {
    res.status(500).json({ error: 'Failed to release expired holds' });
  }
}

export function releaseHoldHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const holdId = parsePositiveId(req.params.holdId);
  if (holdId === null) {
    res.status(400).json({ error: 'Invalid hold ID' });
    return;
  }

  try {
    const result = releaseHoldForUser({
      holdId,
      userId: req.user.id,
      nowUtcIso: new Date().toISOString(),
    });
    if (!result.ok) {
      if (result.reason === 'not_found') {
        res.status(404).json({ error: 'Hold not found' });
        return;
      }
      if (result.reason === 'forbidden') {
        res.status(403).json({ error: 'Not allowed to release this hold' });
        return;
      }
      res.status(409).json({ error: 'Hold is not active' });
      return;
    }
    res.status(200).json({ released: true });
  } catch {
    res.status(500).json({ error: 'Failed to release hold' });
  }
}
