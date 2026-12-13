import { Router } from 'express';
import {
  listDemoMethodsHandler,
  payCheckoutHandler,
  previewCheckoutHandler,
} from '../controllers/checkoutController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

router.get('/demo-methods', authenticate, listDemoMethodsHandler);
router.post('/preview', authenticate, previewCheckoutHandler);
router.post('/pay', authenticate, payCheckoutHandler);

export default router;
