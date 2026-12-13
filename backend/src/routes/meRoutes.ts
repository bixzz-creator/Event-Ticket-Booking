import { Router } from 'express';
import {
  changeMyPasswordHandler,
  getMyProfileHandler,
  updateMyProfileHandler,
} from '../controllers/profileController';
import { listMyPaymentsHandler } from '../controllers/ticketController';
import {
  addRecentlyViewedHandler,
  addSearchHistoryHandler,
  addWishlistHandler,
  clearSearchHistoryHandler,
  getRecentlyViewedHandler,
  getSearchHistoryHandler,
  getWishlistHandler,
  removeWishlistHandler,
} from '../controllers/userActivityController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

router.use(authenticate);

router.get('/profile', getMyProfileHandler);
router.put('/profile', updateMyProfileHandler);
router.put('/password', changeMyPasswordHandler);

router.get('/payments', listMyPaymentsHandler);

router.get('/wishlist', getWishlistHandler);
router.post('/wishlist', addWishlistHandler);
router.delete('/wishlist/:eventId', removeWishlistHandler);

router.get('/recently-viewed', getRecentlyViewedHandler);
router.post('/recently-viewed', addRecentlyViewedHandler);

router.get('/search-history', getSearchHistoryHandler);
router.post('/search-history', addSearchHistoryHandler);
router.delete('/search-history', clearSearchHistoryHandler);

export default router;
