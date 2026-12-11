import { Router } from 'express';
import { cancelBookingHandler, getMyBookingsHandler } from '../controllers/bookingController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

router.get('/me', authenticate, getMyBookingsHandler);
router.post('/:id/cancel', authenticate, cancelBookingHandler);

export default router;
