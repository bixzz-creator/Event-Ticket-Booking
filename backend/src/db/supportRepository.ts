import { getDatabase } from './database';

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type SupportSenderRole = 'user' | 'admin';

export interface HelpFaqRecord {
  id: number;
  category: string;
  question: string;
  answer: string;
  keywords: string;
  sortOrder: number;
}

export interface SupportTicketMessage {
  id: number;
  ticketId: number;
  senderUserId: number;
  senderRole: SupportSenderRole;
  body: string;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: number;
  userId: number;
  subject: string;
  status: SupportTicketStatus;
  createdAt: string;
  updatedAt: string;
  messages: SupportTicketMessage[];
}

const VALID_STATUSES = new Set<SupportTicketStatus>([
  'open',
  'in_progress',
  'resolved',
  'closed',
]);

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
  created_at: string;
}): SupportTicketMessage {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    senderUserId: row.sender_user_id,
    senderRole: row.sender_role,
    body: row.body,
    createdAt: row.created_at,
  };
}

function listMessages(ticketId: number): SupportTicketMessage[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, ticket_id, sender_user_id, sender_role, body, created_at
       FROM support_ticket_messages
       WHERE ticket_id = ?
       ORDER BY datetime(created_at) ASC, id ASC`
    )
    .all(ticketId) as Array<{
    id: number;
    ticket_id: number;
    sender_user_id: number;
    sender_role: SupportSenderRole;
    body: string;
    created_at: string;
  }>;
  return rows.map(mapMessage);
}

function mapTicket(row: {
  id: number;
  user_id: number;
  subject: string;
  status: SupportTicketStatus;
  created_at: string;
  updated_at: string;
}): SupportTicketRecord {
  return {
    id: row.id,
    userId: row.user_id,
    subject: row.subject,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages: listMessages(row.id),
  };
}

export function listHelpFaqs(query?: string): HelpFaqRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, category, question, answer, keywords, sort_order
       FROM help_faqs
       ORDER BY sort_order ASC, id ASC`
    )
    .all() as Array<{
    id: number;
    category: string;
    question: string;
    answer: string;
    keywords: string;
    sort_order: number;
  }>;

  const faqs = rows.map(mapFaq);
  const trimmed = query?.trim();
  if (!trimmed) {
    return faqs;
  }

  const needle = trimmed.toLowerCase();
  return faqs.filter((faq) =>
    `${faq.category} ${faq.question} ${faq.answer} ${faq.keywords}`
      .toLowerCase()
      .includes(needle)
  );
}

export function createSupportTicket(input: {
  userId: number;
  subject: string;
  message: string;
}): SupportTicketRecord {
  const db = getDatabase();
  const ticketId = db.transaction(() => {
    const insertTicket = db
      .prepare(
        `INSERT INTO support_tickets (user_id, subject, status)
         VALUES (?, ?, 'open')`
      )
      .run(input.userId, input.subject);
    const id = Number(insertTicket.lastInsertRowid);
    db.prepare(
      `INSERT INTO support_ticket_messages (ticket_id, sender_user_id, sender_role, body)
       VALUES (?, ?, 'user', ?)`
    ).run(id, input.userId, input.message);
    return id;
  })();

  return getSupportTicketForUser(ticketId, input.userId)!;
}

export function listSupportTicketsForUser(userId: number): SupportTicketRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, user_id, subject, status, created_at, updated_at
       FROM support_tickets
       WHERE user_id = ?
       ORDER BY datetime(updated_at) DESC, id DESC`
    )
    .all(userId) as Array<{
    id: number;
    user_id: number;
    subject: string;
    status: SupportTicketStatus;
    created_at: string;
    updated_at: string;
  }>;
  return rows.map(mapTicket);
}

export function listAllSupportTickets(): SupportTicketRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, user_id, subject, status, created_at, updated_at
       FROM support_tickets
       ORDER BY datetime(updated_at) DESC, id DESC`
    )
    .all() as Array<{
    id: number;
    user_id: number;
    subject: string;
    status: SupportTicketStatus;
    created_at: string;
    updated_at: string;
  }>;
  return rows.map(mapTicket);
}

export function getSupportTicketForUser(
  ticketId: number,
  userId: number
): SupportTicketRecord | undefined {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT id, user_id, subject, status, created_at, updated_at
       FROM support_tickets
       WHERE id = ? AND user_id = ?`
    )
    .get(ticketId, userId) as
    | {
        id: number;
        user_id: number;
        subject: string;
        status: SupportTicketStatus;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  return row ? mapTicket(row) : undefined;
}

export function getSupportTicketById(ticketId: number): SupportTicketRecord | undefined {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT id, user_id, subject, status, created_at, updated_at
       FROM support_tickets
       WHERE id = ?`
    )
    .get(ticketId) as
    | {
        id: number;
        user_id: number;
        subject: string;
        status: SupportTicketStatus;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  return row ? mapTicket(row) : undefined;
}

export function addSupportTicketMessage(input: {
  ticketId: number;
  userId: number;
  message: string;
}): SupportTicketRecord | undefined {
  const db = getDatabase();
  const existing = getSupportTicketForUser(input.ticketId, input.userId);
  if (!existing) {
    return undefined;
  }

  db.transaction(() => {
    db.prepare(
      `INSERT INTO support_ticket_messages (ticket_id, sender_user_id, sender_role, body)
       VALUES (?, ?, 'user', ?)`
    ).run(input.ticketId, input.userId, input.message);
    db.prepare(
      `UPDATE support_tickets
       SET updated_at = datetime('now'),
           status = CASE WHEN status IN ('resolved', 'closed') THEN 'open' ELSE status END
       WHERE id = ?`
    ).run(input.ticketId);
  })();

  return getSupportTicketForUser(input.ticketId, input.userId);
}

export function addAdminSupportTicketReply(input: {
  ticketId: number;
  adminUserId: number;
  message: string;
  status?: SupportTicketStatus;
}): SupportTicketRecord | undefined {
  const db = getDatabase();
  const existing = getSupportTicketById(input.ticketId);
  if (!existing) {
    return undefined;
  }

  if (input.status !== undefined && !VALID_STATUSES.has(input.status)) {
    throw new Error('INVALID_STATUS');
  }

  const nextStatus = input.status ?? 'in_progress';

  db.transaction(() => {
    db.prepare(
      `INSERT INTO support_ticket_messages (ticket_id, sender_user_id, sender_role, body)
       VALUES (?, ?, 'admin', ?)`
    ).run(input.ticketId, input.adminUserId, input.message);
    db.prepare(
      `UPDATE support_tickets
       SET status = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextStatus, input.ticketId);
  })();

  return getSupportTicketById(input.ticketId);
}

export function isValidSupportStatus(value: unknown): value is SupportTicketStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value as SupportTicketStatus);
}
