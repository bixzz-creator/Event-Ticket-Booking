import { Response } from 'express';
import { getEventCalendarIcs, getEventDetailsPayload } from '../db/eventDetailsRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { parsePositiveId } from '../utils/params';

export function getEventDetailsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  const payload = getEventDetailsPayload(eventId, req.user.id, new Date().toISOString());
  if (!payload) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  res.status(200).json(payload);
}

export function getEventCalendarHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  const ics = getEventCalendarIcs(eventId);
  if (!ics) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="eventhub-event-${eventId}.ics"`);
  res.status(200).send(ics);
}
