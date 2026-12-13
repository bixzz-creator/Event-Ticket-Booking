import { Router } from 'express';
import {
  checkInTicketHandler,
  downloadTicketInvoiceHandler,
  downloadTicketPdfHandler,
  listMyTicketsHandler,
  verifyTicketHandler,
} from '../controllers/ticketController';
import { authenticate, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

router.get('/me', authenticate, listMyTicketsHandler);
router.get('/:ticketRef/pdf', authenticate, downloadTicketPdfHandler);
router.get('/:ticketRef/invoice', authenticate, downloadTicketInvoiceHandler);

router.post('/verify', authenticate, requireAdmin, verifyTicketHandler);
router.post('/check-in', authenticate, requireAdmin, checkInTicketHandler);

export default router;
