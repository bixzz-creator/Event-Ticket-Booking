import type Database from 'better-sqlite3';
import type { Migration, MigrationContext } from './types';
import type { PostgresExecutor } from '../postgres/types';

const USER_PREFERENCE_COLUMNS: Array<{ name: string; sqliteType: string; postgresType: string }> = [
  { name: 'preferred_city', sqliteType: 'TEXT', postgresType: 'TEXT' },
  { name: 'favorite_categories', sqliteType: 'TEXT', postgresType: 'TEXT' },
];

function sqliteHasColumn(db: Database.Database, table: string, column: string): boolean {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return columns.some((entry) => entry.name === column);
}

function applySqlite(db: Database.Database): void {
  for (const column of USER_PREFERENCE_COLUMNS) {
    if (!sqliteHasColumn(db, 'users', column.name)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${column.name} ${column.sqliteType}`);
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      body TEXT NOT NULL DEFAULT '',
      moderation_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (moderation_status IN ('pending', 'approved', 'hidden')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, event_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_reviews_event_id ON reviews(event_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON reviews(user_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_moderation_status ON reviews(moderation_status);
  `);
}

async function applyPostgres(executor: PostgresExecutor): Promise<void> {
  await executor.query(`SET search_path TO public`);

  const statements = [
    ...USER_PREFERENCE_COLUMNS.map(
      (column) =>
        `ALTER TABLE public.users ADD COLUMN IF NOT EXISTS ${column.name} ${column.postgresType}`
    ),
    `CREATE TABLE IF NOT EXISTS public.reviews (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      event_id INTEGER NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      body TEXT NOT NULL DEFAULT '',
      moderation_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (moderation_status IN ('pending', 'approved', 'hidden')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, event_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_reviews_event_id ON public.reviews(event_id)`,
    `CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON public.reviews(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_reviews_moderation_status ON public.reviews(moderation_status)`,
  ];

  for (const sql of statements) {
    await executor.query(sql);
  }
}

export const phase5UserAccountMigration: Migration = {
  version: '004_phase5_user_account',
  description: 'User preference columns and moderated event reviews',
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
