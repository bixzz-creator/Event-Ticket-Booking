import type { PostgresExecutor } from './types';
import type {
  HelpFaqRecord,
  SupportSenderRole,
  SupportTicketRecord,
  SupportTicketMessage,
  SupportTicketStatus,
} from '../supportRepository';

function mapFaq(row: {
  id: number;
  category: string;
  question: string;
  answer: string;
  keywords: string;
  sort_order: number;
}): HelpFaqRecord {
  return {
    id: row.id,
    category: row.category,
    question: row.question,
    answer: row.answer,
    keywords: row.keywords,
    sortOrder: row.sort_order,
  };
}

function mapMessage(row: {
  id: number;
  ticket_id: number;
  sender_user_id: number;
  sender_role: SupportSenderRole;
  body: string;
  created_at: string | Date;
}): SupportTicketMessage {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    senderUserId: row.sender_user_id,
    senderRole: row.sender_role,
    body: row.body,
    createdAt:
      typeof row.created_at === 'string' ? row.created_at : row.created_at.toISOString(),
  };
}

async function listMessages(
  db: PostgresExecutor,
  ticketId: number
): Promise<SupportTicketMessage[]> {
  const result = await db.query<{
    id: number;
    ticket_id: number;
    sender_user_id: number;
    sender_role: SupportSenderRole;
    body: string;
    created_at: string | Date;
  }>(
    `SELECT id, ticket_id, sender_user_id, sender_role, body, created_at
     FROM support_ticket_messages
     WHERE ticket_id = $1
     ORDER BY created_at ASC, id ASC`,
    [ticketId]
  );
  return result.rows.map(mapMessage);
}

async function mapTicket(
  db: PostgresExecutor,
  row: {
    id: number;
    user_id: number;
    subject: string;
    status: SupportTicketStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }
): Promise<SupportTicketRecord> {
  return {
    id: row.id,
    userId: row.user_id,
    subject: row.subject,
    status: row.status,
    createdAt:
      typeof row.created_at === 'string' ? row.created_at : row.created_at.toISOString(),
    updatedAt:
      typeof row.updated_at === 'string' ? row.updated_at : row.updated_at.toISOString(),
    messages: await listMessages(db, row.id),
  };
}

export async function listHelpFaqs(
  db: PostgresExecutor,
  query?: string
): Promise<HelpFaqRecord[]> {
  const result = await db.query<{
    id: number;
    category: string;
    question: string;
    answer: string;
    keywords: string;
    sort_order: number;
  }>(
    `SELECT id, category, question, answer, keywords, sort_order
     FROM help_faqs
     ORDER BY sort_order ASC, id ASC`
  );
  const faqs = result.rows.map(mapFaq);
  const trimmed = query?.trim();
  if (!trimmed) return faqs;
  const needle = trimmed.toLowerCase();
  return faqs.filter((faq) =>
    `${faq.category} ${faq.question} ${faq.answer} ${faq.keywords}`
      .toLowerCase()
      .includes(needle)
  );
}

export async function createSupportTicket(
  db: PostgresExecutor,
  input: { userId: number; subject: string; message: string }
): Promise<SupportTicketRecord> {
  const ticketResult = await db.query<{
    id: number;
    user_id: number;
    subject: string;
    status: SupportTicketStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `INSERT INTO support_tickets (user_id, subject, status)
     VALUES ($1, $2, 'open')
     RETURNING id, user_id, subject, status, created_at, updated_at`,
    [input.userId, input.subject]
  );
  const ticket = ticketResult.rows[0];
  await db.query(
    `INSERT INTO support_ticket_messages (ticket_id, sender_user_id, sender_role, body)
     VALUES ($1, $2, 'user', $3)`,
    [ticket.id, input.userId, input.message]
  );
  return mapTicket(db, ticket);
}

export async function listSupportTicketsForUser(
  db: PostgresExecutor,
  userId: number
): Promise<SupportTicketRecord[]> {
  const result = await db.query<{
    id: number;
    user_id: number;
    subject: string;
    status: SupportTicketStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `SELECT id, user_id, subject, status, created_at, updated_at
     FROM support_tickets
     WHERE user_id = $1
     ORDER BY updated_at DESC, id DESC`,
    [userId]
  );
  return Promise.all(result.rows.map((row) => mapTicket(db, row)));
}

export async function listAllSupportTickets(
  db: PostgresExecutor
): Promise<SupportTicketRecord[]> {
  const result = await db.query<{
    id: number;
    user_id: number;
    subject: string;
    status: SupportTicketStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `SELECT id, user_id, subject, status, created_at, updated_at
     FROM support_tickets
     ORDER BY updated_at DESC, id DESC`
  );
  return Promise.all(result.rows.map((row) => mapTicket(db, row)));
}

export async function getSupportTicketForUser(
  db: PostgresExecutor,
  ticketId: number,
  userId: number
): Promise<SupportTicketRecord | undefined> {
  const result = await db.query<{
    id: number;
    user_id: number;
    subject: string;
    status: SupportTicketStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `SELECT id, user_id, subject, status, created_at, updated_at
     FROM support_tickets
     WHERE id = $1 AND user_id = $2`,
    [ticketId, userId]
  );
  const row = result.rows[0];
  return row ? mapTicket(db, row) : undefined;
}

export async function getSupportTicketById(
  db: PostgresExecutor,
  ticketId: number
): Promise<SupportTicketRecord | undefined> {
  const result = await db.query<{
    id: number;
    user_id: number;
    subject: string;
    status: SupportTicketStatus;
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `SELECT id, user_id, subject, status, created_at, updated_at
     FROM support_tickets
     WHERE id = $1`,
    [ticketId]
  );
  const row = result.rows[0];
  return row ? mapTicket(db, row) : undefined;
}

export async function addSupportTicketMessage(
  db: PostgresExecutor,
  input: { ticketId: number; userId: number; message: string }
): Promise<SupportTicketRecord | undefined> {
  const existing = await getSupportTicketForUser(db, input.ticketId, input.userId);
  if (!existing) return undefined;

  await db.query(
    `INSERT INTO support_ticket_messages (ticket_id, sender_user_id, sender_role, body)
     VALUES ($1, $2, 'user', $3)`,
    [input.ticketId, input.userId, input.message]
  );
  await db.query(
    `UPDATE support_tickets
     SET updated_at = NOW(),
         status = CASE WHEN status IN ('resolved', 'closed') THEN 'open' ELSE status END
     WHERE id = $1`,
    [input.ticketId]
  );
  return getSupportTicketForUser(db, input.ticketId, input.userId);
}

export async function addAdminSupportTicketReply(
  db: PostgresExecutor,
  input: {
    ticketId: number;
    adminUserId: number;
    message: string;
    status?: SupportTicketStatus;
  }
): Promise<SupportTicketRecord | undefined> {
  const existing = await getSupportTicketById(db, input.ticketId);
  if (!existing) return undefined;

  const nextStatus = input.status ?? 'in_progress';
  await db.query(
    `INSERT INTO support_ticket_messages (ticket_id, sender_user_id, sender_role, body)
     VALUES ($1, $2, 'admin', $3)`,
    [input.ticketId, input.adminUserId, input.message]
  );
  await db.query(
    `UPDATE support_tickets SET status = $1, updated_at = NOW() WHERE id = $2`,
    [nextStatus, input.ticketId]
  );
  return getSupportTicketById(db, input.ticketId);
}
