import { Response } from 'express';
import { writeAuditLog } from '../db/auditRepository';
import { answerChatbotMessage } from '../services/chatbot';
import {
  addAdminSupportTicketReply,
  addSupportTicketMessage,
  createSupportTicket,
  getSupportTicketById,
  getSupportTicketForUser,
  isValidSupportStatus,
  listAllSupportTickets,
  listHelpFaqs,
  listSupportTicketsForUser,
} from '../db/supportRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { parsePositiveId } from '../utils/params';

export function listHelpFaqsHandler(req: AuthenticatedRequest, res: Response): void {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const faqs = listHelpFaqs(q);
    res.status(200).json({ faqs });
  } catch {
    res.status(500).json({ error: 'Failed to load help FAQs' });
  }
}

export function chatbotHandler(req: AuthenticatedRequest, res: Response): void {
  const message = (req.body as { message?: unknown })?.message;
  if (typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'message is required' });
    return;
  }

  try {
    const result = answerChatbotMessage(message);
    res.status(200).json(result);
  } catch (error) {
    if (error instanceof Error && error.message === 'EMPTY_MESSAGE') {
      res.status(400).json({ error: 'message is required' });
      return;
    }
    res.status(500).json({ error: 'Failed to answer chatbot message' });
  }
}

export function listMySupportTicketsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const tickets = listSupportTicketsForUser(req.user.id);
    res.status(200).json({ tickets });
  } catch {
    res.status(500).json({ error: 'Failed to load support tickets' });
  }
}

export function createSupportTicketHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const body = (req.body ?? {}) as { subject?: unknown; message?: unknown };
  if (typeof body.subject !== 'string' || !body.subject.trim()) {
    res.status(400).json({ error: 'subject is required' });
    return;
  }
  if (typeof body.message !== 'string' || !body.message.trim()) {
    res.status(400).json({ error: 'message is required' });
    return;
  }

  try {
    const ticket = createSupportTicket({
      userId: req.user.id,
      subject: body.subject.trim(),
      message: body.message.trim(),
    });
    res.status(201).json({ ticket });
  } catch {
    res.status(500).json({ error: 'Failed to create support ticket' });
  }
}

export function getMySupportTicketHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const ticketId = parsePositiveId(req.params.id);
  if (ticketId === null) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  try {
    const ticket =
      req.user.role === 'admin'
        ? getSupportTicketById(ticketId)
        : getSupportTicketForUser(ticketId, req.user.id);
    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found' });
      return;
    }
    res.status(200).json({ ticket });
  } catch {
    res.status(500).json({ error: 'Failed to load support ticket' });
  }
}

export function addMySupportTicketMessageHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const ticketId = parsePositiveId(req.params.id);
  if (ticketId === null) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const message = (req.body as { message?: unknown })?.message;
  if (typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'message is required' });
    return;
  }

  try {
    const ticket = addSupportTicketMessage({
      ticketId,
      userId: req.user.id,
      message: message.trim(),
    });
    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found' });
      return;
    }
    res.status(201).json({ ticket });
  } catch {
    res.status(500).json({ error: 'Failed to add support ticket message' });
  }
}

export function listAdminSupportTicketsHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const tickets = listAllSupportTickets();
    res.status(200).json({ tickets });
  } catch {
    res.status(500).json({ error: 'Failed to load support tickets' });
  }
}

export function adminReplySupportTicketHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const ticketId = parsePositiveId(req.params.id);
  if (ticketId === null) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const body = (req.body ?? {}) as { message?: unknown; status?: unknown };
  if (typeof body.message !== 'string' || !body.message.trim()) {
    res.status(400).json({ error: 'message is required' });
    return;
  }
  if (body.status !== undefined && !isValidSupportStatus(body.status)) {
    res.status(400).json({
      error: 'status must be one of open, in_progress, resolved, or closed',
    });
    return;
  }

  try {
    const ticket = addAdminSupportTicketReply({
      ticketId,
      adminUserId: req.user.id,
      message: body.message.trim(),
      status: body.status,
    });
    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found' });
      return;
    }

    writeAuditLog({
      adminUserId: req.user.id,
      action: 'support.reply',
      entityType: 'support_ticket',
      entityId: ticket.id,
      details: {
        status: ticket.status,
      },
    });

    res.status(201).json({ ticket });
  } catch (error) {
    if (error instanceof Error && error.message === 'INVALID_STATUS') {
      res.status(400).json({
        error: 'status must be one of open, in_progress, resolved, or closed',
      });
      return;
    }
    res.status(500).json({ error: 'Failed to reply to support ticket' });
  }
}
