import { Router } from 'express';
import {
  getDiscoveryFeedsHandler,
  listDiscoveryCitiesHandler,
  listSearchSuggestionsHandler,
} from '../controllers/discoveryController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

router.get('/feeds', authenticate, getDiscoveryFeedsHandler);
router.get('/cities', authenticate, listDiscoveryCitiesHandler);
router.get('/suggestions', authenticate, listSearchSuggestionsHandler);

export default router;
