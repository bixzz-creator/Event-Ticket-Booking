import { Router } from 'express';
import { cancelBookingHandler, getMyBookingsHandler } from '../controllers/bookingController';
import { refundBookingHandler } from '../controllers/ticketController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

router.get('/me', authenticate, getMyBookingsHandler);
router.post('/:id/cancel', authenticate, cancelBookingHandler);
router.post('/:id/refund', authenticate, refundBookingHandler);

export default router;
