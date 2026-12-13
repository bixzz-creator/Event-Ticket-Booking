import { Router } from 'express';
import {
  deleteReviewHandler,
  moderateReviewHandler,
  updateReviewHandler,
} from '../controllers/reviewController';
import { authenticate, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

router.put('/:id', authenticate, updateReviewHandler);
router.delete('/:id', authenticate, deleteReviewHandler);

export default router;

export const adminReviewRouter = Router();
adminReviewRouter.patch('/:id/moderate', authenticate, requireAdmin, moderateReviewHandler);
