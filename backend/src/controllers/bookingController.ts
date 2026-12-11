import { Response } from 'express';
import { createBookingAtomic, listBookingsByUserId } from '../db/bookingRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { parsePositiveId } from '../utils/params';

interface BookEventBody {
  ticketCount?: unknown;
}

export function bookEventHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  const { ticketCount } = (req.body ?? {}) as BookEventBody;
  if (typeof ticketCount !== 'number' || !Number.isInteger(ticketCount) || ticketCount <= 0) {
    res.status(400).json({ error: 'ticketCount must be a positive integer' });
    return;
  }

  try {
    const result = createBookingAtomic({
      userId: req.user.id,
      eventId,
      ticketCount,
      nowUtcIso: new Date().toISOString(),
    });

    if (!result.ok) {
      if (result.reason === 'not_found') {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      if (result.reason === 'past_event') {
        res.status(400).json({ error: 'Cannot book tickets for a past event' });
        return;
      }
      res.status(409).json({ error: 'Not enough available seats for this event' });
      return;
    }

    res.status(201).json({ booking: result.booking });
  } catch {
    res.status(500).json({ error: 'Failed to complete booking' });
  }
}

export function getMyBookingsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const bookings = listBookingsByUserId(req.user.id);
    res.status(200).json({ bookings });
  } catch {
    res.status(500).json({ error: 'Failed to load bookings' });
  }
}
