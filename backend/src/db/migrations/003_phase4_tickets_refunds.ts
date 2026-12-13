import type Database from 'better-sqlite3';
import type { Migration, MigrationContext } from './types';
import type { PostgresExecutor } from '../postgres/types';

function applySqlite(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL,
      ticket_ref TEXT NOT NULL UNIQUE,
      qr_payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'valid'
        CHECK (status IN ('valid', 'checked_in', 'cancelled', 'refunded')),
      checked_in_at TEXT,
      checked_in_by INTEGER,
      seat_label TEXT,
      unit_price REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
      FOREIGN KEY (checked_in_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS refunds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      reason TEXT,
      status TEXT NOT NULL DEFAULT 'completed'
        CHECK (status IN ('completed', 'pending', 'failed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_booking_id ON tickets(booking_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_refunds_user_id ON refunds(user_id);
  `);
}

async function applyPostgres(executor: PostgresExecutor): Promise<void> {
  await executor.query(`SET search_path TO public`);

  const statements = [
    `CREATE TABLE IF NOT EXISTS public.tickets (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
      ticket_ref TEXT NOT NULL UNIQUE,
      qr_payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'valid'
        CHECK (status IN ('valid', 'checked_in', 'cancelled', 'refunded')),
      checked_in_at TIMESTAMPTZ,
      checked_in_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
      seat_label TEXT,
      unit_price NUMERIC(12,2) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS public.refunds (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      amount NUMERIC(12,2) NOT NULL,
      reason TEXT,
      status TEXT NOT NULL DEFAULT 'completed'
        CHECK (status IN ('completed', 'pending', 'failed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_tickets_booking_id ON public.tickets(booking_id)`,
    `CREATE INDEX IF NOT EXISTS idx_tickets_status ON public.tickets(status)`,
    `CREATE INDEX IF NOT EXISTS idx_refunds_user_id ON public.refunds(user_id)`,
  ];

  for (const sql of statements) {
    await executor.query(sql);
  }
}

export const phase4TicketsRefundsMigration: Migration = {
  version: '003_phase4_tickets_refunds',
  description: 'Digital tickets, QR payloads and simulated refunds',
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
