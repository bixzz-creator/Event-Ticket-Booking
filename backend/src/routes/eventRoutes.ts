import { Router } from 'express';
import { bookEventHandler } from '../controllers/bookingController';
import { browseEventsHandler } from '../controllers/discoveryController';
import {
  addEventSeatsHandler,
  createEventHandler,
  deleteEventHandler,
  listEvents,
  searchEventsHandler,
  updateEventHandler,
} from '../controllers/eventController';
import {
  getEventCalendarHandler,
  getEventDetailsHandler,
} from '../controllers/eventDetailsController';
import {
  createEventReviewHandler,
  listEventReviewsHandler,
} from '../controllers/reviewController';
import {
  createHoldHandler,
  listCategoriesHandler,
  listSeatsHandler,
  releaseExpiredHoldsHandler,
  releaseHoldHandler,
  upsertSeatingHandler,
} from '../controllers/seatingController';
import { authenticate, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

router.get('/search', authenticate, searchEventsHandler);
router.get('/browse', authenticate, browseEventsHandler);
router.get('/', authenticate, listEvents);
router.get('/:id/calendar.ics', authenticate, getEventCalendarHandler);
router.get('/:id/categories', authenticate, listCategoriesHandler);
router.get('/:id/seats', authenticate, listSeatsHandler);
router.get('/:id/reviews', authenticate, listEventReviewsHandler);
router.post('/:id/reviews', authenticate, createEventReviewHandler);
router.get('/:id', authenticate, getEventDetailsHandler);
router.post('/', authenticate, requireAdmin, createEventHandler);
router.post('/:id/add-seats', authenticate, requireAdmin, addEventSeatsHandler);
router.post('/:id/holds/release-expired', authenticate, releaseExpiredHoldsHandler);
router.post('/:id/holds', authenticate, createHoldHandler);
router.post('/:id/book', authenticate, bookEventHandler);
router.delete('/holds/:holdId', authenticate, releaseHoldHandler);
router.put('/:id/seating', authenticate, requireAdmin, upsertSeatingHandler);
router.put('/:id', authenticate, requireAdmin, updateEventHandler);
router.delete('/:id', authenticate, requireAdmin, deleteEventHandler);

export default router;
