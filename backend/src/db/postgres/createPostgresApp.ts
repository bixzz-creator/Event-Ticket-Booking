import cors from 'cors';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import type { Pool } from 'pg';
import { createPostgresPool } from './client';
import {
  cancelBookingAtomic,
  createBookingAtomic,
  listBookingsByUserId,
} from './bookingRepository';
import { previewCheckout, processDemoCheckout } from './checkoutRepository';
import {
  checkInTicket,
  findTicketByRefForUser,
  listDemoPaymentsForUser,
  listTicketsForUser,
  refundBookingAtomic,
  verifyTicket,
} from './ticketRepository';
import { buildDemoInvoice, buildDemoTicketPdf } from '../../services/tickets';
import {
  browseEvents,
  getDiscoveryFeeds,
  listDiscoveryCities,
  listSearchSuggestions,
} from './discoveryRepository';
import {
  getEventCalendarIcs,
  getEventDetailsPayload,
} from './eventDetailsRepository';
import { getPublicHighlights } from './publicHighlightsRepository';
import {
  createSeatHold,
  listEventSeats,
  listTicketCategories,
  releaseExpiredHolds,
  releaseHoldForUser,
  upsertEventSeating,
} from './seatingRepository';
import {
  addSearchHistory,
  addToWishlist,
  clearSearchHistory,
  listRecentlyViewed,
  listSearchHistory,
  listWishlist,
  recordRecentlyViewed,
  removeFromWishlist,
} from './userActivityRepository';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  type EventInput,
  type EventSearchFilters,
  findEventByCode,
  findEventById,
  listUpcomingEvents,
  searchUpcomingEvents,
  updateEvent,
} from './eventRepository';
import type { BrowseFilters, DiscoverySort } from '../../services/discoveryShared';
import {
  listDemoPaymentMethods,
  type DemoPaymentMethod,
} from '../../services/demoPayments';
import type { CategoryInput, SeatInput, SeatingMode } from '../seatingRepository';
import { isForeignKeyConstraintError, isUniqueConstraintError } from './pgErrors';
import {
  assertPostgresApiMode,
  resolvePostgresApiConnectionString,
} from './runtime';
import {
  createUser,
  findUserByEmail,
  findUserByEmailWithPassword,
  findUserById,
  type PublicUser,
} from './userRepository';
import {
  getUserPasswordHash,
  getUserProfile,
  updateUserPasswordHash,
  updateUserProfile,
} from './profileRepository';
import {
  createReview,
  deleteReview,
  eventExists,
  findReviewById,
  listApprovedReviewsForEvent,
  moderateReview,
  type ReviewModerationStatus,
  updateReview,
  userHasConfirmedBooking,
} from './reviewRepository';
import {
  countUnreadNotifications,
  createNotificationWithDelivery,
  listDeliveryLogsForUser,
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
} from './notificationRepository';
import {
  addAdminSupportTicketReply,
  addSupportTicketMessage,
  createSupportTicket,
  getSupportTicketById,
  getSupportTicketForUser,
  listAllSupportTickets,
  listHelpFaqs,
  listSupportTicketsForUser,
} from './supportRepository';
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
} from './adminAnalyticsRepository';
import { listAuditLogs, writeAuditLog } from './auditRepository';
import { answerChatbotMessage } from '../../services/chatbot';
import { isValidSupportStatus } from '../supportRepository';
import bcrypt from 'bcrypt';
import { signAuthToken, verifyAuthToken } from '../../utils/jwt';
import { parsePositiveId } from '../../utils/params';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_SALT_ROUNDS = 10;
const INVALID_CREDENTIALS_ERROR = 'Invalid email or password';

function parseFavoriteCategories(
  value: unknown
): { ok: true; value: string[] } | { ok: false } {
  if (value === undefined) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    return { ok: false };
  }
  return {
    ok: true,
    value: value.map((item) => item.trim()).filter(Boolean),
  };
}

function parseReviewRating(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
    return null;
  }
  return value;
}

function parseReviewBody(value: unknown): string | null {
  if (value === undefined || value === null) {
    return '';
  }
  if (typeof value !== 'string') {
    return null;
  }
  return value.trim();
}

function parseModerationStatus(value: unknown): ReviewModerationStatus | null {
  if (value === 'pending' || value === 'approved' || value === 'hidden') {
    return value;
  }
  return null;
}

interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

function createCorsMiddleware() {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw) {
    return cors();
  }

  const allowedOrigins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  });
}

function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void handler(req, res, next).catch(next);
  };
}

type ValidationResult = { valid: true; data: EventInput } | { valid: false; error: string };

function validateEventPayload(body: unknown): ValidationResult {
  const {
    eventCode,
    name,
    venue,
    category,
    eventDateTime,
    ticketPrice,
    availableSeats,
  } = (body ?? {}) as Record<string, unknown>;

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

function validateSearchFilters(
  query: Request['query']
): { valid: true; filters: EventSearchFilters } | { valid: false; error: string } {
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

function createAuthenticate(pool: Pool) {
  return asyncHandler(async (req: AuthenticatedRequest, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication token is required' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication token is required' });
      return;
    }

    try {
      const payload = verifyAuthToken(token);
      const user = await findUserById(pool, payload.userId);

      if (!user) {
        res.status(401).json({ error: 'User no longer exists' });
        return;
      }

      req.user = user;
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  });
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }

  next();
}

/**
 * Builds an Express app whose data layer is PostgreSQL only.
 * Never falls back to SQLite / DB_PATH / better-sqlite3.
 */
export function createPostgresApp(pool?: Pool): Express {
  assertPostgresApiMode();

  const activePool =
    pool ??
    createPostgresPool(resolvePostgresApiConnectionString(), {
      max: 10,
      connectionTimeoutMillis: 20000,
    });

  const authenticate = createAuthenticate(activePool);
  const app = express();

  app.use(createCorsMiddleware());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.post(
    '/api/auth/register',
    asyncHandler(async (req, res) => {
      const { name, email, password, role } = (req.body ?? {}) as Record<string, unknown>;

      if (role !== undefined && role !== 'user') {
        res.status(403).json({ error: 'Users cannot register as admin' });
        return;
      }

      if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Name, email, and password are required' });
        return;
      }

      const trimmedName = name.trim();
      const normalizedEmail = email.trim().toLowerCase();

      if (!trimmedName || !normalizedEmail || !password) {
        res.status(400).json({ error: 'Name, email, and password are required' });
        return;
      }

      if (!EMAIL_REGEX.test(normalizedEmail)) {
        res.status(400).json({ error: 'Invalid email address' });
        return;
      }

      if (password.length < MIN_PASSWORD_LENGTH) {
        res.status(400).json({ error: 'Password must be at least 8 characters long' });
        return;
      }

      const existingUser = await findUserByEmail(activePool, normalizedEmail);
      if (existingUser) {
        res.status(409).json({ error: 'Email is already registered' });
        return;
      }

      try {
        const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
        const user = await createUser(activePool, {
          name: trimmedName,
          email: normalizedEmail,
          passwordHash,
        });
        res.status(201).json({ user });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          res.status(409).json({ error: 'Email is already registered' });
          return;
        }
        res.status(500).json({ error: 'Failed to register user' });
      }
    })
  );

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const { email, password } = (req.body ?? {}) as Record<string, unknown>;

      if (typeof email !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Email and password are required' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !password) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
      }

      const user = await findUserByEmailWithPassword(activePool, normalizedEmail);
      if (!user) {
        res.status(401).json({ error: INVALID_CREDENTIALS_ERROR });
        return;
      }

      const isPasswordValid = await bcrypt.compare(password, user.password_hash);
      if (!isPasswordValid) {
        res.status(401).json({ error: INVALID_CREDENTIALS_ERROR });
        return;
      }

      try {
        const token = signAuthToken({ userId: user.id, role: user.role });
        res.status(200).json({
          token,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
          },
        });
      } catch {
        res.status(500).json({ error: 'Failed to generate authentication token' });
      }
    })
  );

  const validDiscoverySorts = new Set<DiscoverySort>([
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

  app.get(
    '/api/discovery/public-highlights',
    asyncHandler(async (_req, res) => {
      const highlights = await getPublicHighlights(activePool, new Date().toISOString());
      res.status(200).json(highlights);
    })
  );

  app.get(
    '/api/discovery/feeds',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const feeds = await getDiscoveryFeeds(activePool, req.user.id, new Date().toISOString());
      res.status(200).json(feeds);
    })
  );

  app.get(
    '/api/discovery/cities',
    authenticate,
    asyncHandler(async (_req, res) => {
      const cities = await listDiscoveryCities(activePool, new Date().toISOString());
      res.status(200).json({ cities });
    })
  );

  app.get(
    '/api/discovery/suggestions',
    authenticate,
    asyncHandler(async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const suggestions = await listSearchSuggestions(
        activePool,
        new Date().toISOString(),
        q
      );
      res.status(200).json({ suggestions });
    })
  );

  app.get(
    '/api/events/search',
    authenticate,
    asyncHandler(async (req, res) => {
      const validation = validateSearchFilters(req.query);
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      try {
        const events = await searchUpcomingEvents(
          activePool,
          new Date().toISOString(),
          validation.filters
        );
        res.status(200).json({ events });
      } catch {
        res.status(500).json({ error: 'Failed to search events' });
      }
    })
  );

  app.get(
    '/api/events/browse',
    authenticate,
    asyncHandler(async (req, res) => {
      const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'date_asc';
      if (!validDiscoverySorts.has(sortRaw as DiscoverySort)) {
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

      const result = await browseEvents(activePool, new Date().toISOString(), filters);
      res.status(200).json(result);
    })
  );

  app.get(
    '/api/events',
    authenticate,
    asyncHandler(async (_req, res) => {
      try {
        const events = await listUpcomingEvents(activePool, new Date().toISOString());
        res.status(200).json({ events });
      } catch {
        res.status(500).json({ error: 'Failed to load events' });
      }
    })
  );

  app.get(
    '/api/events/:id/calendar.ics',
    authenticate,
    asyncHandler(async (req, res) => {
      const eventId = parsePositiveId(req.params.id);
      if (eventId === null) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }
      const ics = await getEventCalendarIcs(activePool, eventId);
      if (!ics) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="eventhub-event-${eventId}.ics"`
      );
      res.status(200).send(ics);
    })
  );

  app.get(
    '/api/events/:id/categories',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const categories = await listTicketCategories(activePool, eventId);
        res.status(200).json({ categories });
      } catch {
        res.status(500).json({ error: 'Failed to load ticket categories' });
      }
    })
  );

  app.get(
    '/api/events/:id/seats',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const layout = await listEventSeats(activePool, eventId);
        res.status(200).json(layout);
      } catch (error) {
        if (error instanceof Error && error.message === 'EVENT_NOT_FOUND') {
          res.status(404).json({ error: 'Event not found' });
          return;
        }
        res.status(500).json({ error: 'Failed to load seating layout' });
      }
    })
  );

  app.put(
    '/api/events/:id/seating',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const result = await upsertEventSeating(activePool, {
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
        await writeAuditLog(activePool, {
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
    })
  );

  app.post(
    '/api/events/:id/holds/release-expired',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const releasedCount = await releaseExpiredHolds(activePool, new Date().toISOString());
        res.status(200).json({ releasedCount, eventId });
      } catch {
        res.status(500).json({ error: 'Failed to release expired holds' });
      }
    })
  );

  app.post(
    '/api/events/:id/holds',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
      if (
        !Array.isArray(seatIds) ||
        seatIds.some((id) => typeof id !== 'number' || !Number.isInteger(id))
      ) {
        res.status(400).json({ error: 'seatIds must be an array of integers' });
        return;
      }
      try {
        const result = await createSeatHold(activePool, {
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
    })
  );

  app.delete(
    '/api/events/holds/:holdId',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const result = await releaseHoldForUser(activePool, {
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
    })
  );

  app.get(
    '/api/events/:id/reviews',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const eventId = parsePositiveId(req.params.id);
      if (eventId === null) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }
      if (!(await eventExists(activePool, eventId))) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      const reviews = await listApprovedReviewsForEvent(activePool, eventId);
      res.status(200).json({ reviews });
    })
  );

  app.post(
    '/api/events/:id/reviews',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const eventId = parsePositiveId(req.params.id);
      if (eventId === null) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }
      if (!(await eventExists(activePool, eventId))) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }

      const rating = parseReviewRating((req.body as { rating?: unknown })?.rating);
      if (rating === null) {
        res.status(400).json({ error: 'rating must be an integer between 1 and 5' });
        return;
      }
      const body = parseReviewBody((req.body as { body?: unknown })?.body);
      if (body === null) {
        res.status(400).json({ error: 'body must be a string' });
        return;
      }

      if (!(await userHasConfirmedBooking(activePool, req.user.id, eventId))) {
        res.status(403).json({
          error: 'A confirmed booking for this event is required to leave a review',
        });
        return;
      }

      try {
        const review = await createReview(activePool, {
          userId: req.user.id,
          eventId,
          rating,
          body,
        });
        res.status(201).json({ review });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          res.status(409).json({ error: 'You have already reviewed this event' });
          return;
        }
        res.status(500).json({ error: 'Failed to create review' });
      }
    })
  );

  app.put(
    '/api/reviews/:id',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const reviewId = parsePositiveId(req.params.id);
      if (reviewId === null) {
        res.status(400).json({ error: 'Invalid review ID' });
        return;
      }
      const existing = await findReviewById(activePool, reviewId);
      if (!existing) {
        res.status(404).json({ error: 'Review not found' });
        return;
      }
      if (existing.userId !== req.user.id) {
        res.status(403).json({ error: 'You can only edit your own reviews' });
        return;
      }
      const rating = parseReviewRating((req.body as { rating?: unknown })?.rating);
      if (rating === null) {
        res.status(400).json({ error: 'rating must be an integer between 1 and 5' });
        return;
      }
      const body = parseReviewBody((req.body as { body?: unknown })?.body);
      if (body === null) {
        res.status(400).json({ error: 'body must be a string' });
        return;
      }
      const review = await updateReview(activePool, reviewId, { rating, body });
      if (!review) {
        res.status(404).json({ error: 'Review not found' });
        return;
      }
      res.status(200).json({ review });
    })
  );

  app.delete(
    '/api/reviews/:id',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const reviewId = parsePositiveId(req.params.id);
      if (reviewId === null) {
        res.status(400).json({ error: 'Invalid review ID' });
        return;
      }
      const existing = await findReviewById(activePool, reviewId);
      if (!existing) {
        res.status(404).json({ error: 'Review not found' });
        return;
      }
      if (existing.userId !== req.user.id && req.user.role !== 'admin') {
        res.status(403).json({ error: 'You can only delete your own reviews' });
        return;
      }
      await deleteReview(activePool, reviewId);
      res.status(200).json({ deleted: true });
    })
  );

  app.patch(
    '/api/admin/reviews/:id/moderate',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const reviewId = parsePositiveId(req.params.id);
      if (reviewId === null) {
        res.status(400).json({ error: 'Invalid review ID' });
        return;
      }
      const moderationStatus = parseModerationStatus(
        (req.body as { moderationStatus?: unknown })?.moderationStatus
      );
      if (!moderationStatus) {
        res.status(400).json({
          error: 'moderationStatus must be one of pending, approved, or hidden',
        });
        return;
      }
      const review = await moderateReview(activePool, reviewId, moderationStatus);
      if (!review) {
        res.status(404).json({ error: 'Review not found' });
        return;
      }
      await writeAuditLog(activePool, {
        adminUserId: req.user.id,
        action: 'review.moderate',
        entityType: 'review',
        entityId: review.id,
        details: { moderationStatus },
      });
      res.status(200).json({ review });
    })
  );

  app.get(
    '/api/events/:id',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const eventId = parsePositiveId(req.params.id);
      if (eventId === null) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }
      const payload = await getEventDetailsPayload(
        activePool,
        eventId,
        req.user.id,
        new Date().toISOString()
      );
      if (!payload) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      res.status(200).json(payload);
    })
  );

  app.post(
    '/api/events',
    authenticate,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const validation = validateEventPayload(req.body);
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const existing = await findEventByCode(activePool, validation.data.eventCode);
      if (existing) {
        res.status(409).json({ error: 'Event code already exists' });
        return;
      }

      try {
        const event = await createEvent(activePool, validation.data);
        res.status(201).json({ event });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          res.status(409).json({ error: 'Event code already exists' });
          return;
        }
        res.status(500).json({ error: 'Failed to create event' });
      }
    })
  );

  app.post(
    '/api/events/:id/add-seats',
    authenticate,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const eventId = parsePositiveId(req.params.id);
      if (eventId === null) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      const body = (req.body ?? {}) as { seats?: unknown; seatsToAdd?: unknown };
      const seatsValue = body.seats !== undefined ? body.seats : body.seatsToAdd;
      if (typeof seatsValue !== 'number' || !Number.isInteger(seatsValue) || seatsValue <= 0) {
        res.status(400).json({ error: 'seats must be a positive integer' });
        return;
      }

      try {
        const updatedEvent = await addEventSeats(activePool, eventId, seatsValue);
        if (!updatedEvent) {
          res.status(404).json({ error: 'Event not found' });
          return;
        }
        res.status(200).json({ event: updatedEvent });
      } catch {
        res.status(500).json({ error: 'Failed to add seats' });
      }
    })
  );

  app.post(
    '/api/events/:id/book',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      const eventId = parsePositiveId(req.params.id);
      if (eventId === null) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      const body = (req.body ?? {}) as { tickets?: unknown; ticketCount?: unknown };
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
        const result = await createBookingAtomic(activePool, {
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

        const event = await findEventById(activePool, eventId);
        await createNotificationWithDelivery(activePool, {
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
    })
  );

  app.put(
    '/api/events/:id',
    authenticate,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const eventId = parsePositiveId(req.params.id);
      if (eventId === null) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      const existingEvent = await findEventById(activePool, eventId);
      if (!existingEvent) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }

      const validation = validateEventPayload(req.body);
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const eventWithSameCode = await findEventByCode(activePool, validation.data.eventCode);
      if (eventWithSameCode && eventWithSameCode.id !== eventId) {
        res.status(409).json({ error: 'Event code already exists' });
        return;
      }

      try {
        const updated = await updateEvent(activePool, eventId, validation.data);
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
    })
  );

  app.delete(
    '/api/events/:id',
    authenticate,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const eventId = parsePositiveId(req.params.id);
      if (eventId === null) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      try {
        const deleted = await deleteEvent(activePool, eventId);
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
    })
  );

  app.get(
    '/api/bookings/me',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      try {
        const bookings = await listBookingsByUserId(activePool, req.user.id);
        res.status(200).json({ bookings });
      } catch {
        res.status(500).json({ error: 'Failed to load bookings' });
      }
    })
  );

  app.post(
    '/api/bookings/:id/cancel',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const result = await cancelBookingAtomic(activePool, {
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

        const event = await findEventById(activePool, result.booking.eventId);
        await createNotificationWithDelivery(activePool, {
          userId: req.user.id,
          type: 'booking_cancelled',
          bookingId: result.booking.id,
          eventName: event?.name,
        });

        res.status(200).json({ booking: result.booking });
      } catch {
        res.status(500).json({ error: 'Failed to cancel booking' });
      }
    })
  );

  app.post(
    '/api/bookings/:id/refund',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
          ? (req.body as { reason: string }).reason
          : null;

      try {
        const result = await refundBookingAtomic(activePool, {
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

        const event = await findEventById(activePool, result.booking.eventId);
        await createNotificationWithDelivery(activePool, {
          userId: req.user.id,
          type: 'refund_processed',
          bookingId: result.booking.id,
          eventName: event?.name,
          amount: result.refund.amount,
          metadata: { refundId: result.refund.id },
        });

        if (req.user.role === 'admin') {
          await writeAuditLog(activePool, {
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
    })
  );

  app.get(
    '/api/tickets/me',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      try {
        const result = await listTicketsForUser(activePool, req.user.id);
        res.status(200).json(result);
      } catch {
        res.status(500).json({ error: 'Failed to load tickets' });
      }
    })
  );

  app.get(
    '/api/tickets/:ticketRef/pdf',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const ticket = await findTicketByRefForUser(activePool, ticketRef, req.user.id);
        if (!ticket) {
          res.status(404).json({ error: 'Ticket not found' });
          return;
        }
        const body = buildDemoTicketPdf(ticket.ticketRef);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="eventhub-ticket-${ticket.ticketRef}.txt"`
        );
        res.status(200).send(body);
      } catch {
        res.status(500).json({ error: 'Failed to generate ticket PDF' });
      }
    })
  );

  app.get(
    '/api/tickets/:ticketRef/invoice',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const ticket = await findTicketByRefForUser(activePool, ticketRef, req.user.id);
        if (!ticket) {
          res.status(404).json({ error: 'Ticket not found' });
          return;
        }
        const body = buildDemoInvoice(ticket.ticketRef);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="eventhub-invoice-${ticket.ticketRef}.txt"`
        );
        res.status(200).send(body);
      } catch {
        res.status(500).json({ error: 'Failed to generate invoice' });
      }
    })
  );

  app.post(
    '/api/admin/tickets/verify',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const result = await verifyTicket(activePool, { ticketRef, qrPayload });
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
    })
  );

  app.post(
    '/api/admin/tickets/check-in',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const result = await checkInTicket(activePool, {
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
    })
  );

  app.get(
    '/api/checkout/demo-methods',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      res.status(200).json(listDemoPaymentMethods());
    })
  );

  app.post(
    '/api/checkout/preview',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const result = await previewCheckout(activePool, {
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
    })
  );

  app.post(
    '/api/checkout/pay',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const result = await processDemoCheckout(activePool, {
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
            res.status(403).json({
              error: 'Hold does not belong to the current user',
              notice: result.notice,
            });
            return;
          }
          if (result.reason === 'invalid_promo') {
            res.status(400).json({
              error: 'Invalid or expired promo code',
              notice: result.notice,
            });
            return;
          }
          if (result.reason === 'invalid_account') {
            res.status(400).json({
              error: 'Invalid demo payment account',
              notice: result.notice,
            });
            return;
          }
          if (result.reason === 'expired') {
            res.status(409).json({
              error: 'Seat hold has expired',
              notice: result.notice,
            });
            return;
          }
          res.status(404).json({
            error: 'Hold or event not found',
            notice: result.notice,
          });
          return;
        }

        if (result.created) {
          const event = await findEventById(activePool, result.booking.eventId);
          await createNotificationWithDelivery(activePool, {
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
    })
  );

  app.get(
    '/api/me/profile',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const profile = await getUserProfile(activePool, req.user.id);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      res.status(200).json({ profile });
    })
  );

  app.put(
    '/api/me/profile',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      const body = (req.body ?? {}) as {
        name?: unknown;
        preferredCity?: unknown;
        favoriteCategories?: unknown;
      };

      const current = await getUserProfile(activePool, req.user.id);
      if (!current) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }

      let name = current.name;
      if (body.name !== undefined) {
        if (typeof body.name !== 'string' || !body.name.trim()) {
          res.status(400).json({ error: 'Name must be a non-empty string' });
          return;
        }
        name = body.name.trim();
      }

      let preferredCity = current.preferredCity;
      if (body.preferredCity !== undefined) {
        if (body.preferredCity === null) {
          preferredCity = null;
        } else if (typeof body.preferredCity === 'string') {
          const trimmed = body.preferredCity.trim();
          preferredCity = trimmed.length > 0 ? trimmed : null;
        } else {
          res.status(400).json({ error: 'preferredCity must be a string or null' });
          return;
        }
      }

      let favoriteCategories = current.favoriteCategories;
      if (body.favoriteCategories !== undefined) {
        const parsed = parseFavoriteCategories(body.favoriteCategories);
        if (!parsed.ok) {
          res.status(400).json({ error: 'favoriteCategories must be an array of strings' });
          return;
        }
        favoriteCategories = parsed.value;
      }

      const profile = await updateUserProfile(activePool, req.user.id, {
        name,
        preferredCity,
        favoriteCategories,
      });
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      res.status(200).json({ profile });
    })
  );

  app.put(
    '/api/me/password',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      const body = (req.body ?? {}) as {
        currentPassword?: unknown;
        newPassword?: unknown;
      };

      if (typeof body.currentPassword !== 'string' || !body.currentPassword) {
        res.status(400).json({ error: 'Current password is required' });
        return;
      }
      if (typeof body.newPassword !== 'string' || !body.newPassword) {
        res.status(400).json({ error: 'New password is required' });
        return;
      }
      if (body.newPassword.length < MIN_PASSWORD_LENGTH) {
        res.status(400).json({ error: 'Password must be at least 8 characters long' });
        return;
      }

      const existingHash = await getUserPasswordHash(activePool, req.user.id);
      if (!existingHash) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const matches = await bcrypt.compare(body.currentPassword, existingHash);
      if (!matches) {
        res.status(401).json({ error: 'Current password is incorrect' });
        return;
      }

      const nextHash = await bcrypt.hash(body.newPassword, BCRYPT_SALT_ROUNDS);
      await updateUserPasswordHash(activePool, req.user.id, nextHash);
      res.status(200).json({ message: 'Password updated successfully' });
    })
  );

  app.get(
    '/api/me/payments',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      try {
        const result = await listDemoPaymentsForUser(activePool, req.user.id);
        res.status(200).json(result);
      } catch {
        res.status(500).json({ error: 'Failed to load payments' });
      }
    })
  );

  app.get(
    '/api/me/wishlist',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const items = await listWishlist(activePool, req.user.id);
      res.status(200).json({ items });
    })
  );

  app.post(
    '/api/me/wishlist',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const rawEventId = (req.body as { eventId?: unknown })?.eventId;
      if (typeof rawEventId !== 'number' || !Number.isInteger(rawEventId) || rawEventId <= 0) {
        res.status(400).json({ error: 'eventId must be a positive integer' });
        return;
      }
      const added = await addToWishlist(activePool, req.user.id, rawEventId);
      if (!added) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      res.status(201).json({ eventId: rawEventId });
    })
  );

  app.delete(
    '/api/me/wishlist/:eventId',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const eventId = parsePositiveId(req.params.eventId);
      if (eventId === null) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }
      await removeFromWishlist(activePool, req.user.id, eventId);
      res.status(200).json({ eventId, removed: true });
    })
  );

  app.get(
    '/api/me/recently-viewed',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const items = await listRecentlyViewed(activePool, req.user.id);
      res.status(200).json({ items });
    })
  );

  app.post(
    '/api/me/recently-viewed',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const rawEventId = (req.body as { eventId?: unknown })?.eventId;
      if (typeof rawEventId !== 'number' || !Number.isInteger(rawEventId) || rawEventId <= 0) {
        res.status(400).json({ error: 'eventId must be a positive integer' });
        return;
      }
      const recorded = await recordRecentlyViewed(activePool, req.user.id, rawEventId);
      if (!recorded) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      res.status(200).json({ eventId: rawEventId });
    })
  );

  app.get(
    '/api/me/search-history',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const items = await listSearchHistory(activePool, req.user.id);
      res.status(200).json({ items });
    })
  );

  app.post(
    '/api/me/search-history',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const query = (req.body as { query?: unknown })?.query;
      if (typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ error: 'query is required' });
        return;
      }
      const item = await addSearchHistory(activePool, req.user.id, query);
      res.status(201).json({ item });
    })
  );

  app.delete(
    '/api/me/search-history',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const cleared = await clearSearchHistory(activePool, req.user.id);
      res.status(200).json({ cleared });
    })
  );

  app.get(
    '/api/notifications',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const notifications = await listNotificationsForUser(activePool, req.user.id);
      res.status(200).json({ notifications });
    })
  );

  app.get(
    '/api/notifications/unread-count',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const unreadCount = await countUnreadNotifications(activePool, req.user.id);
      res.status(200).json({ unreadCount });
    })
  );

  app.get(
    '/api/notifications/delivery-logs',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const result = await listDeliveryLogsForUser(activePool, req.user.id);
      res.status(200).json(result);
    })
  );

  app.post(
    '/api/notifications/read-all',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const updatedCount = await markAllNotificationsRead(activePool, req.user.id);
      res.status(200).json({ updatedCount });
    })
  );

  app.patch(
    '/api/notifications/:id/read',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const notificationId = parsePositiveId(req.params.id);
      if (notificationId === null) {
        res.status(400).json({ error: 'Invalid notification ID' });
        return;
      }
      const notification = await markNotificationRead(
        activePool,
        req.user.id,
        notificationId
      );
      if (!notification) {
        res.status(404).json({ error: 'Notification not found' });
        return;
      }
      res.status(200).json({ notification });
    })
  );

  app.get(
    '/api/support/faqs',
    asyncHandler(async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const faqs = await listHelpFaqs(activePool, q);
      res.status(200).json({ faqs });
    })
  );

  app.post(
    '/api/support/chatbot',
    asyncHandler(async (req, res) => {
      const message = (req.body as { message?: unknown })?.message;
      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'message is required' });
        return;
      }
      try {
        const result = answerChatbotMessage(message);
        res.status(200).json(result);
      } catch (error) {
        if (error instanceof Error && error.message === 'EMPTY_MESSAGE') {
          res.status(400).json({ error: 'message is required' });
          return;
        }
        res.status(500).json({ error: 'Failed to answer chatbot message' });
      }
    })
  );

  app.get(
    '/api/support/tickets',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const tickets = await listSupportTicketsForUser(activePool, req.user.id);
      res.status(200).json({ tickets });
    })
  );

  app.post(
    '/api/support/tickets',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const body = (req.body ?? {}) as { subject?: unknown; message?: unknown };
      if (typeof body.subject !== 'string' || !body.subject.trim()) {
        res.status(400).json({ error: 'subject is required' });
        return;
      }
      if (typeof body.message !== 'string' || !body.message.trim()) {
        res.status(400).json({ error: 'message is required' });
        return;
      }
      const ticket = await createSupportTicket(activePool, {
        userId: req.user.id,
        subject: body.subject.trim(),
        message: body.message.trim(),
      });
      res.status(201).json({ ticket });
    })
  );

  app.get(
    '/api/support/tickets/:id',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const ticketId = parsePositiveId(req.params.id);
      if (ticketId === null) {
        res.status(400).json({ error: 'Invalid ticket ID' });
        return;
      }
      const ticket =
        req.user.role === 'admin'
          ? await getSupportTicketById(activePool, ticketId)
          : await getSupportTicketForUser(activePool, ticketId, req.user.id);
      if (!ticket) {
        res.status(404).json({ error: 'Support ticket not found' });
        return;
      }
      res.status(200).json({ ticket });
    })
  );

  app.post(
    '/api/support/tickets/:id/messages',
    authenticate,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const ticketId = parsePositiveId(req.params.id);
      if (ticketId === null) {
        res.status(400).json({ error: 'Invalid ticket ID' });
        return;
      }
      const message = (req.body as { message?: unknown })?.message;
      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'message is required' });
        return;
      }
      const ticket = await addSupportTicketMessage(activePool, {
        ticketId,
        userId: req.user.id,
        message: message.trim(),
      });
      if (!ticket) {
        res.status(404).json({ error: 'Support ticket not found' });
        return;
      }
      res.status(201).json({ ticket });
    })
  );

  app.get(
    '/api/admin/support/tickets',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const tickets = await listAllSupportTickets(activePool);
      res.status(200).json({ tickets });
    })
  );

  app.post(
    '/api/admin/support/tickets/:id/replies',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const ticketId = parsePositiveId(req.params.id);
      if (ticketId === null) {
        res.status(400).json({ error: 'Invalid ticket ID' });
        return;
      }
      const body = (req.body ?? {}) as { message?: unknown; status?: unknown };
      if (typeof body.message !== 'string' || !body.message.trim()) {
        res.status(400).json({ error: 'message is required' });
        return;
      }
      if (body.status !== undefined && !isValidSupportStatus(body.status)) {
        res.status(400).json({
          error: 'status must be one of open, in_progress, resolved, or closed',
        });
        return;
      }
      const ticket = await addAdminSupportTicketReply(activePool, {
        ticketId,
        adminUserId: req.user.id,
        message: body.message.trim(),
        status: body.status,
      });
      if (!ticket) {
        res.status(404).json({ error: 'Support ticket not found' });
        return;
      }
      await writeAuditLog(activePool, {
        adminUserId: req.user.id,
        action: 'support.reply',
        entityType: 'support_ticket',
        entityId: ticket.id,
        details: { status: ticket.status },
      });
      res.status(201).json({ ticket });
    })
  );

  app.get(
    '/api/admin/analytics',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      try {
        const payload = await getAdminAnalytics(activePool);
        res.status(200).json(payload);
      } catch {
        res.status(500).json({ error: 'Failed to load analytics' });
      }
    })
  );

  app.get(
    '/api/admin/promos',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      try {
        res.status(200).json({ promos: await listPromos(activePool) });
      } catch {
        res.status(500).json({ error: 'Failed to load promo codes' });
      }
    })
  );

  app.post(
    '/api/admin/promos',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
      if (body.discountType !== 'percent' && body.discountType !== 'flat') {
        res.status(400).json({ error: 'discountType must be percent or flat' });
        return;
      }
      if (
        typeof body.discountValue !== 'number' ||
        !Number.isFinite(body.discountValue) ||
        body.discountValue <= 0
      ) {
        res.status(400).json({ error: 'discountValue must be a positive number' });
        return;
      }
      try {
        const promo = await createPromo(activePool, {
          code: body.code,
          description: typeof body.description === 'string' ? body.description : null,
          discountType: body.discountType,
          discountValue: body.discountValue,
          eventId: typeof body.eventId === 'number' ? body.eventId : null,
          maxRedemptions: typeof body.maxRedemptions === 'number' ? body.maxRedemptions : null,
          isActive: body.isActive !== false,
          expiresAt: typeof body.expiresAt === 'string' ? body.expiresAt : null,
        });
        await writeAuditLog(activePool, {
          adminUserId: req.user.id,
          action: 'promo.create',
          entityType: 'promo',
          entityId: promo.id,
          details: {
            code: promo.code,
            discountType: promo.discountType,
            discountValue: promo.discountValue,
          },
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
    })
  );

  app.put(
    '/api/admin/promos/:id',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const promo = await updatePromo(activePool, promoId, {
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
        await writeAuditLog(activePool, {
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
    })
  );

  app.delete(
    '/api/admin/promos/:id',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const deleted = await deletePromo(activePool, promoId);
        if (!deleted) {
          res.status(404).json({ error: 'Promo code not found' });
          return;
        }
        await writeAuditLog(activePool, {
          adminUserId: req.user.id,
          action: 'promo.delete',
          entityType: 'promo',
          entityId: promoId,
        });
        res.status(200).json({ deleted: true });
      } catch {
        res.status(500).json({ error: 'Failed to delete promo code' });
      }
    })
  );

  app.get(
    '/api/admin/bookings',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      try {
        res.status(200).json({ bookings: await listAdminBookings(activePool) });
      } catch {
        res.status(500).json({ error: 'Failed to load bookings' });
      }
    })
  );

  app.get(
    '/api/admin/payments',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      try {
        res.status(200).json({ payments: await listAdminPayments(activePool) });
      } catch {
        res.status(500).json({ error: 'Failed to load payments' });
      }
    })
  );

  app.get(
    '/api/admin/reviews',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      try {
        const status = typeof req.query.status === 'string' ? req.query.status : undefined;
        res.status(200).json({ reviews: await listAdminReviews(activePool, status) });
      } catch {
        res.status(500).json({ error: 'Failed to load reviews' });
      }
    })
  );

  app.get(
    '/api/admin/audit-logs',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      try {
        res.status(200).json({ logs: await listAuditLogs(activePool) });
      } catch {
        res.status(500).json({ error: 'Failed to load audit logs' });
      }
    })
  );

  app.get(
    '/api/admin/reports/export',
    authenticate,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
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
        const csv = await buildBookingsCsv(activePool);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="eventhub-bookings.csv"');
        res.status(200).send(csv);
      } catch {
        res.status(500).json({ error: 'Failed to export report' });
      }
    })
  );

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled PostgreSQL API error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return app;
}
