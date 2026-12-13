import { Response } from 'express';
import {
  addSearchHistory,
  addToWishlist,
  clearSearchHistory,
  listRecentlyViewed,
  listSearchHistory,
  listWishlist,
  recordRecentlyViewed,
  removeFromWishlist,
} from '../db/userActivityRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { parsePositiveId } from '../utils/params';

function parseEventId(body: unknown): number | null {
  const eventId = (body as { eventId?: unknown } | null)?.eventId;
  if (typeof eventId !== 'number' || !Number.isInteger(eventId) || eventId <= 0) {
    return null;
  }
  return eventId;
}

export function getWishlistHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  res.status(200).json({ items: listWishlist(req.user.id) });
}

export function addWishlistHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parseEventId(req.body);
  if (eventId === null) {
    res.status(400).json({ error: 'eventId must be a positive integer' });
    return;
  }

  const added = addToWishlist(req.user.id, eventId);
  if (!added) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  res.status(201).json({ eventId });
}

export function removeWishlistHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.eventId);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  removeFromWishlist(req.user.id, eventId);
  res.status(200).json({ eventId, removed: true });
}

export function getRecentlyViewedHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  res.status(200).json({ items: listRecentlyViewed(req.user.id) });
}

export function addRecentlyViewedHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parseEventId(req.body);
  if (eventId === null) {
    res.status(400).json({ error: 'eventId must be a positive integer' });
    return;
  }

  const recorded = recordRecentlyViewed(req.user.id, eventId);
  if (!recorded) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  res.status(200).json({ eventId });
}

export function getSearchHistoryHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  res.status(200).json({ items: listSearchHistory(req.user.id) });
}

export function addSearchHistoryHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const query = (req.body as { query?: unknown } | null)?.query;
  if (typeof query !== 'string' || !query.trim()) {
    res.status(400).json({ error: 'query is required' });
    return;
  }

  const item = addSearchHistory(req.user.id, query);
  res.status(201).json({ item });
}

export function clearSearchHistoryHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const cleared = clearSearchHistory(req.user.id);
  res.status(200).json({ cleared });
}
