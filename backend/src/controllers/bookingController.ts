import { Response } from 'express';
import {
  cancelBookingAtomic,
  createBookingAtomic,
  listBookingsByUserId,
} from '../db/bookingRepository';
import { findEventById } from '../db/eventRepository';
import { createNotificationWithDelivery } from '../db/notificationRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { parsePositiveId } from '../utils/params';

interface BookEventBody {
  tickets?: unknown;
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

  const body = (req.body ?? {}) as BookEventBody;
  if (
    body.tickets !== undefined &&
    body.ticketCount !== undefined &&
    body.tickets !== body.ticketCount
  ) {
    res.status(400).json({ error: 'Conflicting tickets and ticketCount values provided' });
    return;
  }

  const ticketCount = body.tickets !== undefined ? body.tickets : body.ticketCount;
  if (typeof ticketCount !== 'number' || !Number.isInteger(ticketCount) || ticketCount <= 0) {
    res.status(400).json({ error: 'tickets must be a positive integer' });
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
      if (result.reason === 'reserved_seating_required') {
        res.status(409).json({
          error: 'Reserved seating events require seat selection and checkout',
        });
        return;
      }
      res.status(409).json({ error: 'Not enough available seats for this event' });
      return;
    }

    const event = findEventById(eventId);
    createNotificationWithDelivery({
      userId: req.user.id,
      type: 'booking_confirmed',
      bookingId: result.booking.id,
      eventName: event?.name,
      amount: result.booking.totalPrice,
    });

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

export function cancelBookingHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const bookingId = parsePositiveId(req.params.id);
  if (bookingId === null) {
    res.status(400).json({ error: 'Invalid booking ID' });
    return;
  }

  try {
    const result = cancelBookingAtomic({
      bookingId,
      userId: req.user.id,
      nowUtcIso: new Date().toISOString(),
    });

    if (!result.ok) {
      if (result.reason === 'not_found') {
        res.status(404).json({ error: 'Booking not found' });
        return;
      }
      if (result.reason === 'forbidden') {
        res.status(403).json({ error: 'You can only cancel your own bookings' });
        return;
      }
      if (result.reason === 'event_started') {
        res.status(400).json({ error: 'Cannot cancel a booking after the event has started' });
        return;
      }
      res.status(409).json({ error: 'Booking is already cancelled' });
      return;
    }

    const event = findEventById(result.booking.eventId);
    createNotificationWithDelivery({
      userId: req.user.id,
      type: 'booking_cancelled',
      bookingId: result.booking.id,
      eventName: event?.name,
    });

    res.status(200).json({ booking: result.booking });
  } catch {
    res.status(500).json({ error: 'Failed to cancel booking' });
  }
}
