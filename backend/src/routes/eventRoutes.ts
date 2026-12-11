import { Router } from 'express';
import { bookEventHandler } from '../controllers/bookingController';
import {
  addEventSeatsHandler,
  createEventHandler,
  deleteEventHandler,
  listEvents,
  searchEventsHandler,
  updateEventHandler,
} from '../controllers/eventController';
import { authenticate, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

router.get('/search', authenticate, searchEventsHandler);
router.get('/', authenticate, listEvents);
router.post('/', authenticate, requireAdmin, createEventHandler);
router.post('/:id/add-seats', authenticate, requireAdmin, addEventSeatsHandler);
router.post('/:id/book', authenticate, bookEventHandler);
router.put('/:id', authenticate, requireAdmin, updateEventHandler);
router.delete('/:id', authenticate, requireAdmin, deleteEventHandler);

export default router;
