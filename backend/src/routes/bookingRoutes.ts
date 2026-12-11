import { Router } from 'express';
import { getMyBookingsHandler } from '../controllers/bookingController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

router.get('/me', authenticate, getMyBookingsHandler);

export default router;
