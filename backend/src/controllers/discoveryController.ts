import { Request, Response } from 'express';
import {
  browseEvents,
  getDiscoveryFeeds,
  listDiscoveryCities,
  listSearchSuggestions,
} from '../db/discoveryRepository';
import { getPublicHighlights } from '../db/publicHighlightsRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import type { BrowseFilters, DiscoverySort } from '../services/discoveryShared';

const VALID_SORTS = new Set<DiscoverySort>([
  'price_asc',
  'price_desc',
  'date_asc',
  'date_desc',
  'popularity',
]);

function parseOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function getPublicHighlightsHandler(_req: Request, res: Response): void {
  const highlights = getPublicHighlights(new Date().toISOString());
  res.status(200).json(highlights);
}

export function getDiscoveryFeedsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const nowUtcIso = new Date().toISOString();
  const feeds = getDiscoveryFeeds(req.user.id, nowUtcIso);
  res.status(200).json(feeds);
}

export function browseEventsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'date_asc';
  if (!VALID_SORTS.has(sortRaw as DiscoverySort)) {
    res.status(400).json({ error: 'Invalid sort option' });
    return;
  }

  const filters: BrowseFilters = {
    city: typeof req.query.city === 'string' ? req.query.city : undefined,
    category: typeof req.query.category === 'string' ? req.query.category : undefined,
    q: typeof req.query.q === 'string' ? req.query.q : undefined,
    minPrice: parseOptionalNumber(req.query.minPrice),
    maxPrice: parseOptionalNumber(req.query.maxPrice),
    freeOnly: req.query.freeOnly === 'true' || req.query.freeOnly === '1',
    sort: sortRaw as DiscoverySort,
    page: parseOptionalNumber(req.query.page),
    pageSize: parseOptionalNumber(req.query.pageSize),
  };

  const nowUtcIso = new Date().toISOString();
  const result = browseEvents(nowUtcIso, filters);
  res.status(200).json(result);
}

export function listDiscoveryCitiesHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const cities = listDiscoveryCities(new Date().toISOString());
  res.status(200).json({ cities });
}

export function listSearchSuggestionsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const suggestions = listSearchSuggestions(new Date().toISOString(), q);
  res.status(200).json({ suggestions });
}
