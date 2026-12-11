import { Router } from 'express';
import {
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
router.put('/:id', authenticate, requireAdmin, updateEventHandler);
router.delete('/:id', authenticate, requireAdmin, deleteEventHandler);

export default router;
