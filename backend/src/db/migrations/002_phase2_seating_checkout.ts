import type Database from 'better-sqlite3';
import type { Migration, MigrationContext } from './types';
import type { PostgresExecutor } from '../postgres/types';

function sqliteHasColumn(db: Database.Database, table: string, column: string): boolean {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return columns.some((entry) => entry.name === column);
}

function applySqlite(db: Database.Database): void {
  if (!sqliteHasColumn(db, 'events', 'seating_mode')) {
    db.exec(`ALTER TABLE events ADD COLUMN seating_mode TEXT NOT NULL DEFAULT 'ga'`);
  }
  if (!sqliteHasColumn(db, 'events', 'layout_config')) {
    db.exec(`ALTER TABLE events ADD COLUMN layout_config TEXT`);
  }

  const bookingColumns: Array<{ name: string; type: string }> = [
    { name: 'hold_id', type: 'INTEGER' },
    { name: 'promo_code', type: 'TEXT' },
    { name: 'discount_amount', type: 'REAL NOT NULL DEFAULT 0' },
    { name: 'payment_status', type: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'idempotency_key', type: 'TEXT' },
  ];
  for (const column of bookingColumns) {
    if (!sqliteHasColumn(db, 'bookings', column.name)) {
      db.exec(`ALTER TABLE bookings ADD COLUMN ${column.name} ${column.type}`);
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS ticket_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      capacity INTEGER NOT NULL,
      available_count INTEGER NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(event_id, code),
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS seats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL,
      ticket_category_id INTEGER NOT NULL,
      section TEXT NOT NULL,
      row_label TEXT NOT NULL,
      seat_number TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'held', 'booked', 'reserved', 'accessible')),
      is_accessible INTEGER NOT NULL DEFAULT 0,
      UNIQUE(event_id, section, row_label, seat_number),
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
      FOREIGN KEY (ticket_category_id) REFERENCES ticket_categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS seat_holds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'converted', 'expired', 'released')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS seat_hold_items (
      hold_id INTEGER NOT NULL,
      seat_id INTEGER NOT NULL,
      ticket_category_id INTEGER NOT NULL,
      PRIMARY KEY (hold_id, seat_id),
      FOREIGN KEY (hold_id) REFERENCES seat_holds(id) ON DELETE CASCADE,
      FOREIGN KEY (seat_id) REFERENCES seats(id) ON DELETE CASCADE,
      FOREIGN KEY (ticket_category_id) REFERENCES ticket_categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT,
      discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'flat')),
      discount_value REAL NOT NULL,
      event_id INTEGER,
      max_redemptions INTEGER,
      redemption_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS demo_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER,
      user_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      method TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed', 'cancelled')),
      transaction_ref TEXT NOT NULL UNIQUE,
      idempotency_key TEXT NOT NULL UNIQUE,
      failure_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS booking_seats (
      booking_id INTEGER NOT NULL,
      seat_id INTEGER NOT NULL,
      ticket_category_id INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      PRIMARY KEY (booking_id, seat_id),
      UNIQUE(seat_id),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
      FOREIGN KEY (seat_id) REFERENCES seats(id) ON DELETE CASCADE,
      FOREIGN KEY (ticket_category_id) REFERENCES ticket_categories(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_idempotency_key
      ON bookings(idempotency_key) WHERE idempotency_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_ticket_categories_event_id ON ticket_categories(event_id);
    CREATE INDEX IF NOT EXISTS idx_seats_event_id ON seats(event_id);
    CREATE INDEX IF NOT EXISTS idx_seats_status ON seats(event_id, status);
    CREATE INDEX IF NOT EXISTS idx_seat_holds_expires ON seat_holds(status, expires_at);
    CREATE INDEX IF NOT EXISTS idx_demo_payments_user ON demo_payments(user_id);
  `);
}

async function applyPostgres(executor: PostgresExecutor): Promise<void> {
  await executor.query(`SET search_path TO public`);

  const statements = [
    `ALTER TABLE public.events ADD COLUMN IF NOT EXISTS seating_mode TEXT NOT NULL DEFAULT 'ga'`,
    `ALTER TABLE public.events ADD COLUMN IF NOT EXISTS layout_config TEXT`,
    `ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS hold_id INTEGER`,
    `ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS promo_code TEXT`,
    `ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0`,
    `ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'none'`,
    `ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS idempotency_key TEXT`,
    `CREATE TABLE IF NOT EXISTS public.ticket_categories (
      id SERIAL PRIMARY KEY,
      event_id INTEGER NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      price NUMERIC(12,2) NOT NULL,
      capacity INTEGER NOT NULL,
      available_count INTEGER NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(event_id, code)
    )`,
    `CREATE TABLE IF NOT EXISTS public.seats (
      id SERIAL PRIMARY KEY,
      event_id INTEGER NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
      ticket_category_id INTEGER NOT NULL REFERENCES public.ticket_categories(id) ON DELETE CASCADE,
      section TEXT NOT NULL,
      row_label TEXT NOT NULL,
      seat_number TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'held', 'booked', 'reserved', 'accessible')),
      is_accessible BOOLEAN NOT NULL DEFAULT FALSE,
      UNIQUE(event_id, section, row_label, seat_number)
    )`,
    `CREATE TABLE IF NOT EXISTS public.seat_holds (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      event_id INTEGER NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'converted', 'expired', 'released')),
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS public.seat_hold_items (
      hold_id INTEGER NOT NULL REFERENCES public.seat_holds(id) ON DELETE CASCADE,
      seat_id INTEGER NOT NULL REFERENCES public.seats(id) ON DELETE CASCADE,
      ticket_category_id INTEGER NOT NULL REFERENCES public.ticket_categories(id) ON DELETE CASCADE,
      PRIMARY KEY (hold_id, seat_id)
    )`,
    `CREATE TABLE IF NOT EXISTS public.promo_codes (
      id SERIAL PRIMARY KEY,
      code CITEXT NOT NULL UNIQUE,
      description TEXT,
      discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'flat')),
      discount_value NUMERIC(12,2) NOT NULL,
      event_id INTEGER REFERENCES public.events(id) ON DELETE SET NULL,
      max_redemptions INTEGER,
      redemption_count INTEGER NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      expires_at TIMESTAMPTZ
    )`,
    `CREATE TABLE IF NOT EXISTS public.demo_payments (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER REFERENCES public.bookings(id) ON DELETE SET NULL,
      user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      event_id INTEGER NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
      amount NUMERIC(12,2) NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      method TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed', 'cancelled')),
      transaction_ref TEXT NOT NULL UNIQUE,
      idempotency_key TEXT NOT NULL UNIQUE,
      failure_reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS public.booking_seats (
      booking_id INTEGER NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
      seat_id INTEGER NOT NULL REFERENCES public.seats(id) ON DELETE CASCADE,
      ticket_category_id INTEGER NOT NULL REFERENCES public.ticket_categories(id) ON DELETE CASCADE,
      unit_price NUMERIC(12,2) NOT NULL,
      PRIMARY KEY (booking_id, seat_id),
      UNIQUE(seat_id)
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_idempotency_key
      ON public.bookings(idempotency_key) WHERE idempotency_key IS NOT NULL`,
    `CREATE INDEX IF NOT EXISTS idx_ticket_categories_event_id ON public.ticket_categories(event_id)`,
    `CREATE INDEX IF NOT EXISTS idx_seats_event_id ON public.seats(event_id)`,
    `CREATE INDEX IF NOT EXISTS idx_seats_status ON public.seats(event_id, status)`,
    `CREATE INDEX IF NOT EXISTS idx_seat_holds_expires ON public.seat_holds(status, expires_at)`,
    `CREATE INDEX IF NOT EXISTS idx_demo_payments_user ON public.demo_payments(user_id)`,
  ];

  for (const sql of statements) {
    await executor.query(sql);
  }
}

export const phase2SeatingCheckoutMigration: Migration = {
  version: '002_phase2_seating_checkout',
  description: 'Ticket categories, seating layout, holds, promo codes and demo payments',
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
