import { Response } from 'express';
import { writeAuditLog } from '../db/auditRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { findEventById } from '../db/eventRepository';
import { createNotificationWithDelivery } from '../db/notificationRepository';
import {
  checkInTicket,
  findTicketDocumentForUser,
  listDemoPaymentsForUser,
  listTicketsForUser,
  refundBookingAtomic,
  verifyTicket,
} from '../db/ticketRepository';
import { buildDemoInvoice, buildDemoTicketPdf } from '../services/tickets';
import { parsePositiveId } from '../utils/params';

export function listMyTicketsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const result = listTicketsForUser(req.user.id);
    res.status(200).json(result);
  } catch {
    res.status(500).json({ error: 'Failed to load tickets' });
  }
}

export async function downloadTicketPdfHandler(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const ticketRef = String(req.params.ticketRef ?? '').trim();
  if (!ticketRef) {
    res.status(400).json({ error: 'Invalid ticket reference' });
    return;
  }

  try {
    const document = findTicketDocumentForUser(ticketRef, req.user.id);
    if (!document) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    const body = await buildDemoTicketPdf(document);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="eventhub-ticket-${document.ticketRef}.pdf"`
    );
    res.status(200).send(body);
  } catch {
    res.status(500).json({ error: 'Failed to generate ticket PDF' });
  }
}

export async function downloadTicketInvoiceHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const ticketRef = String(req.params.ticketRef ?? '').trim();
  if (!ticketRef) {
    res.status(400).json({ error: 'Invalid ticket reference' });
    return;
  }

  try {
    const document = findTicketDocumentForUser(ticketRef, req.user.id);
    if (!document) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    const body = await buildDemoInvoice(document);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="eventhub-invoice-${document.ticketRef}.pdf"`
    );
    res.status(200).send(body);
  } catch {
    res.status(500).json({ error: 'Failed to generate invoice' });
  }
}

export function verifyTicketHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const body = (req.body ?? {}) as { ticketRef?: unknown; qrPayload?: unknown };
  const ticketRef = typeof body.ticketRef === 'string' ? body.ticketRef : undefined;
  const qrPayload = typeof body.qrPayload === 'string' ? body.qrPayload : undefined;

  if (!ticketRef && !qrPayload) {
    res.status(400).json({ error: 'ticketRef or qrPayload is required' });
    return;
  }

  try {
    const result = verifyTicket({ ticketRef, qrPayload });
    if (!result.ok) {
      if (result.reason === 'invalid_payload') {
        res.status(400).json({ error: 'Invalid QR payload signature' });
        return;
      }
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    res.status(200).json({ ticket: result.ticket, notice: result.notice });
  } catch {
    res.status(500).json({ error: 'Failed to verify ticket' });
  }
}

export function checkInTicketHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const body = (req.body ?? {}) as { ticketRef?: unknown; qrPayload?: unknown };
  const ticketRef = typeof body.ticketRef === 'string' ? body.ticketRef : undefined;
  const qrPayload = typeof body.qrPayload === 'string' ? body.qrPayload : undefined;

  if (!ticketRef && !qrPayload) {
    res.status(400).json({ error: 'ticketRef or qrPayload is required' });
    return;
  }

  try {
    const result = checkInTicket({
      ticketRef,
      qrPayload,
      adminUserId: req.user.id,
      nowUtcIso: new Date().toISOString(),
    });

    if (!result.ok) {
      if (result.reason === 'invalid_payload') {
        res.status(400).json({ error: 'Invalid QR payload signature' });
        return;
      }
      if (result.reason === 'already_checked_in') {
        res.status(409).json({ error: 'Ticket already checked in' });
        return;
      }
      if (result.reason === 'not_valid') {
        res.status(409).json({ error: 'Ticket is not valid for check-in' });
        return;
      }
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    res.status(200).json({ ticket: result.ticket, notice: result.notice });
  } catch {
    res.status(500).json({ error: 'Failed to check in ticket' });
  }
}

export function refundBookingHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const bookingId = parsePositiveId(req.params.id);
  if (bookingId === null) {
    res.status(400).json({ error: 'Invalid booking ID' });
    return;
  }

  const reason =
    typeof (req.body as { reason?: unknown })?.reason === 'string'
      ? ((req.body as { reason: string }).reason)
      : null;

  try {
    const result = refundBookingAtomic({
      bookingId,
      userId: req.user.id,
      reason,
      nowUtcIso: new Date().toISOString(),
    });

    if (!result.ok) {
      if (result.reason === 'not_found') {
        res.status(404).json({ error: 'Booking not found' });
        return;
      }
      if (result.reason === 'forbidden') {
        res.status(403).json({ error: 'You can only refund your own bookings' });
        return;
      }
      if (result.reason === 'event_started') {
        res.status(400).json({ error: 'Cannot refund a booking after the event has started' });
        return;
      }
      res.status(409).json({ error: 'Booking has already been refunded' });
      return;
    }

    const event = findEventById(result.booking.eventId);
    createNotificationWithDelivery({
      userId: req.user.id,
      type: 'refund_processed',
      bookingId: result.booking.id,
      eventName: event?.name,
      amount: result.refund.amount,
      metadata: { refundId: result.refund.id },
    });

    if (req.user.role === 'admin') {
      writeAuditLog({
        adminUserId: req.user.id,
        action: 'booking.refund',
        entityType: 'booking',
        entityId: result.booking.id,
        details: {
          refundId: result.refund.id,
          amount: result.refund.amount,
          reason,
        },
      });
    }

    res.status(201).json({
      refund: result.refund,
      booking: result.booking,
      notice: result.notice,
    });
  } catch {
    res.status(500).json({ error: 'Failed to process refund' });
  }
}

export function listMyPaymentsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const result = listDemoPaymentsForUser(req.user.id);
    res.status(200).json(result);
  } catch {
    res.status(500).json({ error: 'Failed to load payments' });
  }
}
