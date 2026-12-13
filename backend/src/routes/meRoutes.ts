import { Router } from 'express';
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

router.get('/wishlist', getWishlistHandler);
router.post('/wishlist', addWishlistHandler);
router.delete('/wishlist/:eventId', removeWishlistHandler);

router.get('/recently-viewed', getRecentlyViewedHandler);
router.post('/recently-viewed', addRecentlyViewedHandler);

router.get('/search-history', getSearchHistoryHandler);
router.post('/search-history', addSearchHistoryHandler);
router.delete('/search-history', clearSearchHistoryHandler);

export default router;
