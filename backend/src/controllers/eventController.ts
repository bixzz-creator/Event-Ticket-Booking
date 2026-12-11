import { Request, Response } from 'express';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  EventInput,
  EventSearchFilters,
  findEventByCode,
  findEventById,
  listUpcomingEvents,
  searchUpcomingEvents,
  updateEvent,
} from '../db/eventRepository';
import { parsePositiveId } from '../utils/params';

interface EventRequestBody {
  eventCode?: unknown;
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  eventDateTime?: unknown;
  ticketPrice?: unknown;
  availableSeats?: unknown;
}

type ValidationResult =
  | { valid: true; data: EventInput }
  | { valid: false; error: string };

function validateEventPayload(body: unknown): ValidationResult {
  const {
    eventCode,
    name,
    venue,
    category,
    eventDateTime,
    ticketPrice,
    availableSeats,
  } = (body ?? {}) as EventRequestBody;

  if (
    typeof eventCode !== 'string' ||
    typeof name !== 'string' ||
    typeof venue !== 'string' ||
    typeof category !== 'string' ||
    typeof eventDateTime !== 'string'
  ) {
    return {
      valid: false,
      error: 'Event code, name, venue, category, and date/time are required',
    };
  }

  const trimmedCode = eventCode.trim();
  const trimmedName = name.trim();
  const trimmedVenue = venue.trim();
  const trimmedCategory = category.trim();
  const trimmedDateTime = eventDateTime.trim();

  if (!trimmedCode || !trimmedName || !trimmedVenue || !trimmedCategory || !trimmedDateTime) {
    return {
      valid: false,
      error: 'Event code, name, venue, category, and date/time cannot be empty',
    };
  }

  const parsedDate = new Date(trimmedDateTime);
  if (Number.isNaN(parsedDate.getTime())) {
    return { valid: false, error: 'Invalid event date and time' };
  }

  if (typeof ticketPrice !== 'number' || !Number.isFinite(ticketPrice) || ticketPrice < 0) {
    return { valid: false, error: 'Ticket price must be a non-negative number' };
  }

  if (
    typeof availableSeats !== 'number' ||
    !Number.isInteger(availableSeats) ||
    availableSeats < 0
  ) {
    return { valid: false, error: 'Available seats must be a non-negative integer' };
  }

  return {
    valid: true,
    data: {
      eventCode: trimmedCode,
      name: trimmedName,
      venue: trimmedVenue,
      category: trimmedCategory,
      eventDateTime: parsedDate.toISOString(),
      ticketPrice,
      availableSeats,
    },
  };
}

function getSqliteError(error: unknown): { code?: unknown; message?: unknown } | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  return error as { code?: unknown; message?: unknown };
}

function isUniqueConstraintError(error: unknown): boolean {
  return getSqliteError(error)?.code === 'SQLITE_CONSTRAINT_UNIQUE';
}

function isForeignKeyConstraintError(error: unknown): boolean {
  const sqliteError = getSqliteError(error);
  if (!sqliteError) {
    return false;
  }
  if (sqliteError.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    return true;
  }
  return (
    sqliteError.code === 'SQLITE_CONSTRAINT_TRIGGER' &&
    typeof sqliteError.message === 'string' &&
    sqliteError.message.includes('FOREIGN KEY')
  );
}

export function listEvents(_req: Request, res: Response): void {
  try {
    const events = listUpcomingEvents(new Date().toISOString());
    res.status(200).json({ events });
  } catch {
    res.status(500).json({ error: 'Failed to load events' });
  }
}

type SearchFilterValidationResult =
  | { valid: true; filters: EventSearchFilters }
  | { valid: false; error: string };

function readQueryString(value: unknown): { ok: true; value?: string } | { ok: false } {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (typeof value !== 'string') {
    return { ok: false };
  }
  const trimmed = value.trim();
  return { ok: true, value: trimmed || undefined };
}

function parseOptionalUtcDate(
  raw: string | undefined,
  fieldName: string
): { valid: true; value?: string } | { valid: false; error: string } {
  if (raw === undefined) {
    return { valid: true, value: undefined };
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return { valid: false, error: `Invalid ${fieldName} parameter` };
  }
  return { valid: true, value: parsed.toISOString() };
}

function parseOptionalNonNegativeNumber(
  raw: string | undefined,
  fieldName: string
): { valid: true; value?: number } | { valid: false; error: string } {
  if (raw === undefined) {
    return { valid: true, value: undefined };
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { valid: false, error: `${fieldName} must be a non-negative number` };
  }
  return { valid: true, value: parsed };
}

function validateSearchFilters(query: Request['query']): SearchFilterValidationResult {
  const nameParam = readQueryString(query.name);
  const venueParam = readQueryString(query.venue);
  const categoryParam = readQueryString(query.category);
  const startDateParam = readQueryString(query.startDate);
  const endDateParam = readQueryString(query.endDate);
  const minPriceParam = readQueryString(query.minPrice);
  const maxPriceParam = readQueryString(query.maxPrice);

  if (
    !nameParam.ok ||
    !venueParam.ok ||
    !categoryParam.ok ||
    !startDateParam.ok ||
    !endDateParam.ok ||
    !minPriceParam.ok ||
    !maxPriceParam.ok
  ) {
    return { valid: false, error: 'Invalid query parameter format' };
  }

  const startDate = parseOptionalUtcDate(startDateParam.value, 'startDate');
  if (!startDate.valid) {
    return startDate;
  }

  const endDate = parseOptionalUtcDate(endDateParam.value, 'endDate');
  if (!endDate.valid) {
    return endDate;
  }

  if (startDate.value && endDate.value && startDate.value > endDate.value) {
    return { valid: false, error: 'startDate cannot be after endDate' };
  }

  const minPrice = parseOptionalNonNegativeNumber(minPriceParam.value, 'minPrice');
  if (!minPrice.valid) {
    return minPrice;
  }

  const maxPrice = parseOptionalNonNegativeNumber(maxPriceParam.value, 'maxPrice');
  if (!maxPrice.valid) {
    return maxPrice;
  }

  if (
    minPrice.value !== undefined &&
    maxPrice.value !== undefined &&
    minPrice.value > maxPrice.value
  ) {
    return { valid: false, error: 'minPrice cannot be greater than maxPrice' };
  }

  return {
    valid: true,
    filters: {
      name: nameParam.value,
      venue: venueParam.value,
      category: categoryParam.value,
      startDate: startDate.value,
      endDate: endDate.value,
      minPrice: minPrice.value,
      maxPrice: maxPrice.value,
    },
  };
}

export function searchEventsHandler(req: Request, res: Response): void {
  const validation = validateSearchFilters(req.query);
  if (!validation.valid) {
    res.status(400).json({ error: validation.error });
    return;
  }

  try {
    const events = searchUpcomingEvents(new Date().toISOString(), validation.filters);
    res.status(200).json({ events });
  } catch {
    res.status(500).json({ error: 'Failed to search events' });
  }
}

export function createEventHandler(req: Request, res: Response): void {
  const validation = validateEventPayload(req.body);
  if (!validation.valid) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const existing = findEventByCode(validation.data.eventCode);
  if (existing) {
    res.status(409).json({ error: 'Event code already exists' });
    return;
  }

  try {
    const event = createEvent(validation.data);
    res.status(201).json({ event });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      res.status(409).json({ error: 'Event code already exists' });
      return;
    }
    res.status(500).json({ error: 'Failed to create event' });
  }
}

export function updateEventHandler(req: Request, res: Response): void {
  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  const existingEvent = findEventById(eventId);
  if (!existingEvent) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  const validation = validateEventPayload(req.body);
  if (!validation.valid) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const eventWithSameCode = findEventByCode(validation.data.eventCode);
  if (eventWithSameCode && eventWithSameCode.id !== eventId) {
    res.status(409).json({ error: 'Event code already exists' });
    return;
  }

  try {
    const updated = updateEvent(eventId, validation.data);
    if (!updated) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    res.status(200).json({ event: updated });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      res.status(409).json({ error: 'Event code already exists' });
      return;
    }
    res.status(500).json({ error: 'Failed to update event' });
  }
}

export function deleteEventHandler(req: Request, res: Response): void {
  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  try {
    const deleted = deleteEvent(eventId);
    if (!deleted) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    res.status(200).json({ message: 'Event deleted successfully' });
  } catch (error) {
    if (isForeignKeyConstraintError(error)) {
      res.status(409).json({ error: 'Cannot delete an event with existing bookings' });
      return;
    }
    res.status(500).json({ error: 'Failed to delete event' });
  }
}

interface AddSeatsRequestBody {
  seats?: unknown;
}

export function addEventSeatsHandler(req: Request, res: Response): void {
  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  const { seats } = (req.body ?? {}) as AddSeatsRequestBody;
  if (typeof seats !== 'number' || !Number.isInteger(seats) || seats <= 0) {
    res.status(400).json({ error: 'seats must be a positive integer' });
    return;
  }

  try {
    const updatedEvent = addEventSeats(eventId, seats);
    if (!updatedEvent) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    res.status(200).json({ event: updatedEvent });
  } catch {
    res.status(500).json({ error: 'Failed to add seats' });
  }
}
