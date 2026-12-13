import type Database from 'better-sqlite3';
import type { Migration, MigrationContext } from './types';
import type { PostgresExecutor } from '../postgres/types';

function applySqlite(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (admin_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_user_id ON audit_logs(admin_user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
  `);
}

async function applyPostgres(executor: PostgresExecutor): Promise<void> {
  await executor.query(`SET search_path TO public`);

  const statements = [
    `CREATE TABLE IF NOT EXISTS public.audit_logs (
      id SERIAL PRIMARY KEY,
      admin_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_user_id ON public.audit_logs(admin_user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at)`,
    `CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action)`,
  ];

  for (const sql of statements) {
    await executor.query(sql);
  }
}

export const phase7AdminAnalyticsMigration: Migration = {
  version: '006_phase7_admin_analytics',
  description: 'Admin audit logs for analytics dashboard sensitive actions',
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
