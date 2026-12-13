import { Router } from 'express';
import {
  addMySupportTicketMessageHandler,
  adminReplySupportTicketHandler,
  chatbotHandler,
  createSupportTicketHandler,
  getMySupportTicketHandler,
  listAdminSupportTicketsHandler,
  listHelpFaqsHandler,
  listMySupportTicketsHandler,
} from '../controllers/supportController';
import { authenticate, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

router.get('/faqs', listHelpFaqsHandler);
router.post('/chatbot', chatbotHandler);

router.get('/tickets', authenticate, listMySupportTicketsHandler);
router.post('/tickets', authenticate, createSupportTicketHandler);
router.get('/tickets/:id', authenticate, getMySupportTicketHandler);
router.post('/tickets/:id/messages', authenticate, addMySupportTicketMessageHandler);

export default router;

export const adminSupportRouter = Router();
adminSupportRouter.get('/tickets', authenticate, requireAdmin, listAdminSupportTicketsHandler);
adminSupportRouter.post(
  '/tickets/:id/replies',
  authenticate,
  requireAdmin,
  adminReplySupportTicketHandler
);
