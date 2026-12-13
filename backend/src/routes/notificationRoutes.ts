import { Router } from 'express';
import {
  listDeliveryLogsHandler,
  listNotificationsHandler,
  markAllNotificationsReadHandler,
  markNotificationReadHandler,
  unreadNotificationCountHandler,
} from '../controllers/notificationController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

router.use(authenticate);

router.get('/', listNotificationsHandler);
router.get('/unread-count', unreadNotificationCountHandler);
router.get('/delivery-logs', listDeliveryLogsHandler);
router.post('/read-all', markAllNotificationsReadHandler);
router.patch('/:id/read', markNotificationReadHandler);

export default router;
