import type Database from 'better-sqlite3';
import type { Migration, MigrationContext } from './types';
import type { PostgresExecutor } from '../postgres/types';

const HELP_FAQ_SEED: Array<{
  category: string;
  question: string;
  answer: string;
  keywords: string;
  sortOrder: number;
}> = [
  {
    category: 'Booking',
    question: 'How do I book tickets on EventHub?',
    answer:
      'Browse events, open an event page, then either book general admission tickets or select reserved seats and complete demo checkout.',
    keywords: 'book booking tickets reserve seats',
    sortOrder: 1,
  },
  {
    category: 'Payments',
    question: 'Are EventHub payments real?',
    answer:
      'No. EventHub checkout uses simulated demo payment methods only. No real money is charged and no real card or UPI credentials are collected.',
    keywords: 'payment pay upi card demo simulated money',
    sortOrder: 2,
  },
  {
    category: 'Cancellation',
    question: 'How can I cancel a booking?',
    answer:
      'Open My Bookings and cancel before the event starts. Cancellation restores inventory and invalidates issued demo tickets.',
    keywords: 'cancel cancellation booking',
    sortOrder: 3,
  },
  {
    category: 'Refunds',
    question: 'How do simulated refunds work?',
    answer:
      'Request a refund from your booking before the event starts. EventHub records a simulated refund once and restores seats. No real bank transfer occurs.',
    keywords: 'refund refunds money back',
    sortOrder: 4,
  },
  {
    category: 'Tickets',
    question: 'How do I download or share my ticket?',
    answer:
      'Confirmed bookings issue demo ticket references with QR payloads. Download the demo PDF/invoice from your tickets wallet, or share the ticket image from the booking details.',
    keywords: 'ticket download pdf qr share invoice',
    sortOrder: 5,
  },
  {
    category: 'Support',
    question: 'How do I contact EventHub support?',
    answer:
      'Use the Help Center chatbot for common questions, or open a support ticket from the Support page. Admins can reply and update ticket status inside EventHub.',
    keywords: 'support help contact ticket chatbot',
    sortOrder: 6,
  },
];

function applySqlite(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);

    CREATE TABLE IF NOT EXISTS notification_delivery_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notification_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      channel TEXT NOT NULL CHECK (channel IN ('email', 'sms')),
      recipient TEXT NOT NULL,
      subject_or_preview TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'simulated_sent',
      is_simulated INTEGER NOT NULL DEFAULT 1 CHECK (is_simulated IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_delivery_logs_user_id ON notification_delivery_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_delivery_logs_notification_id ON notification_delivery_logs(notification_id);

    CREATE TABLE IF NOT EXISTS help_faqs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      keywords TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_help_faqs_sort_order ON help_faqs(sort_order);

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON support_tickets(user_id);
    CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status);

    CREATE TABLE IF NOT EXISTS support_ticket_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      sender_user_id INTEGER NOT NULL,
      sender_role TEXT NOT NULL CHECK (sender_role IN ('user', 'admin')),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket_id
      ON support_ticket_messages(ticket_id);
  `);

  const existingFaqs = (
    db.prepare(`SELECT COUNT(*) AS count FROM help_faqs`).get() as { count: number }
  ).count;
  if (existingFaqs === 0) {
    const insertFaq = db.prepare(
      `INSERT INTO help_faqs (category, question, answer, keywords, sort_order)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (const faq of HELP_FAQ_SEED) {
      insertFaq.run(faq.category, faq.question, faq.answer, faq.keywords, faq.sortOrder);
    }
  }
}

async function applyPostgres(executor: PostgresExecutor): Promise<void> {
  await executor.query(`SET search_path TO public`);

  const statements = [
    `CREATE TABLE IF NOT EXISTS public.notifications (
      id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications(user_id, is_read)`,
    `CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at)`,
    `CREATE TABLE IF NOT EXISTS public.notification_delivery_logs (
      id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      notification_id INTEGER NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      channel TEXT NOT NULL CHECK (channel IN ('email', 'sms')),
      recipient TEXT NOT NULL,
      subject_or_preview TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'simulated_sent',
      is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_delivery_logs_user_id ON public.notification_delivery_logs(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_delivery_logs_notification_id
      ON public.notification_delivery_logs(notification_id)`,
    `CREATE TABLE IF NOT EXISTS public.help_faqs (
      id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      category TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      keywords TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_help_faqs_sort_order ON public.help_faqs(sort_order)`,
    `CREATE TABLE IF NOT EXISTS public.support_tickets (
      id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON public.support_tickets(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets(status)`,
    `CREATE TABLE IF NOT EXISTS public.support_ticket_messages (
      id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      ticket_id INTEGER NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
      sender_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL CHECK (sender_role IN ('user', 'admin')),
      body TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket_id
      ON public.support_ticket_messages(ticket_id)`,
  ];

  for (const sql of statements) {
    await executor.query(sql);
  }

  const faqCount = await executor.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM public.help_faqs`
  );
  if (Number(faqCount.rows[0]?.count ?? 0) === 0) {
    for (const faq of HELP_FAQ_SEED) {
      await executor.query(
        `INSERT INTO public.help_faqs (category, question, answer, keywords, sort_order)
         VALUES ($1, $2, $3, $4, $5)`,
        [faq.category, faq.question, faq.answer, faq.keywords, faq.sortOrder]
      );
    }
  }
}

export const phase6NotificationsSupportMigration: Migration = {
  version: '005_phase6_notifications_support',
  description: 'In-app notifications, simulated delivery logs, help FAQs and support tickets',
  up(context: MigrationContext) {
    if (context.driver === 'sqlite') {
      if (!context.db) {
        throw new Error('SQLite migration requires db');
      }
      applySqlite(context.db);
      return;
    }

    if (!context.executor) {
      throw new Error('Postgres migration requires executor');
    }
    return applyPostgres(context.executor);
  },
};

export { HELP_FAQ_SEED };
