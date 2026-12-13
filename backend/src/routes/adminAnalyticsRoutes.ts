import { Router } from 'express';
import {
  createPromoHandler,
  deletePromoHandler,
  exportReportHandler,
  getAnalyticsHandler,
  listAdminBookingsHandler,
  listAdminPaymentsHandler,
  listAdminReviewsHandler,
  listAuditLogsHandler,
  listPromosHandler,
  updatePromoHandler,
} from '../controllers/adminAnalyticsController';
import { authenticate, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

router.use(authenticate, requireAdmin);

router.get('/analytics', getAnalyticsHandler);
router.get('/promos', listPromosHandler);
router.post('/promos', createPromoHandler);
router.put('/promos/:id', updatePromoHandler);
router.delete('/promos/:id', deletePromoHandler);
router.get('/bookings', listAdminBookingsHandler);
router.get('/payments', listAdminPaymentsHandler);
router.get('/reviews', listAdminReviewsHandler);
router.get('/audit-logs', listAuditLogsHandler);
router.get('/reports/export', exportReportHandler);

export default router;
