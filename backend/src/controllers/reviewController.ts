import { Response } from 'express';
import { writeAuditLog } from '../db/auditRepository';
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
} from '../db/reviewRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { parsePositiveId } from '../utils/params';
import { isUniqueConstraintError } from '../utils/sqliteErrors';

function parseRating(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
    return null;
  }
  return value;
}

function parseBody(value: unknown): string | null {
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

export function listEventReviewsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  if (!eventExists(eventId)) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  res.status(200).json({ reviews: listApprovedReviewsForEvent(eventId) });
}

export function createEventReviewHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const eventId = parsePositiveId(req.params.id);
  if (eventId === null) {
    res.status(400).json({ error: 'Invalid event ID' });
    return;
  }

  if (!eventExists(eventId)) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  const rating = parseRating((req.body as { rating?: unknown })?.rating);
  if (rating === null) {
    res.status(400).json({ error: 'rating must be an integer between 1 and 5' });
    return;
  }

  const body = parseBody((req.body as { body?: unknown })?.body);
  if (body === null) {
    res.status(400).json({ error: 'body must be a string' });
    return;
  }

  if (!userHasConfirmedBooking(req.user.id, eventId)) {
    res.status(403).json({ error: 'A confirmed booking for this event is required to leave a review' });
    return;
  }

  try {
    const review = createReview({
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
}

export function updateReviewHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const reviewId = parsePositiveId(req.params.id);
  if (reviewId === null) {
    res.status(400).json({ error: 'Invalid review ID' });
    return;
  }

  const existing = findReviewById(reviewId);
  if (!existing) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }

  if (existing.userId !== req.user.id) {
    res.status(403).json({ error: 'You can only edit your own reviews' });
    return;
  }

  const rating = parseRating((req.body as { rating?: unknown })?.rating);
  if (rating === null) {
    res.status(400).json({ error: 'rating must be an integer between 1 and 5' });
    return;
  }

  const body = parseBody((req.body as { body?: unknown })?.body);
  if (body === null) {
    res.status(400).json({ error: 'body must be a string' });
    return;
  }

  const review = updateReview(reviewId, { rating, body });
  if (!review) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }

  res.status(200).json({ review });
}

export function deleteReviewHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const reviewId = parsePositiveId(req.params.id);
  if (reviewId === null) {
    res.status(400).json({ error: 'Invalid review ID' });
    return;
  }

  const existing = findReviewById(reviewId);
  if (!existing) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }

  if (existing.userId !== req.user.id && req.user.role !== 'admin') {
    res.status(403).json({ error: 'You can only delete your own reviews' });
    return;
  }

  deleteReview(reviewId);
  res.status(200).json({ deleted: true });
}

export function moderateReviewHandler(req: AuthenticatedRequest, res: Response): void {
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

  const review = moderateReview(reviewId, moderationStatus);
  if (!review) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }

  writeAuditLog({
    adminUserId: req.user.id,
    action: 'review.moderate',
    entityType: 'review',
    entityId: review.id,
    details: { moderationStatus },
  });

  res.status(200).json({ review });
}
