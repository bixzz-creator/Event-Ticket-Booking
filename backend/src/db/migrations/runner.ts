import type Database from 'better-sqlite3';
import { registeredMigrations } from './index';
import type {
  Migration,
  MigrationDriver,
  MigrationRunResult,
  MigrationTarget,
} from './types';
import { isPool, type PostgresExecutor } from '../postgres/types';

function ensureSqliteMigrationsTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

async function ensurePostgresMigrationsTable(executor: PostgresExecutor): Promise<void> {
  await executor.query(`SET search_path TO public`);
  await executor.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

function getSqliteAppliedVersions(db: Database.Database): string[] {
  ensureSqliteMigrationsTable(db);
  const rows = db
    .prepare(`SELECT version FROM schema_migrations ORDER BY version ASC`)
    .all() as Array<{ version: string }>;
  return rows.map((row) => row.version);
}

async function getPostgresAppliedVersions(executor: PostgresExecutor): Promise<string[]> {
  await ensurePostgresMigrationsTable(executor);
  const result = await executor.query<{ version: string }>(
    `SELECT version FROM public.schema_migrations ORDER BY version ASC`
  );
  return result.rows.map((row) => row.version);
}

function markSqliteApplied(db: Database.Database, version: string): void {
  db.prepare(`INSERT INTO schema_migrations (version) VALUES (?)`).run(version);
}

async function markPostgresApplied(executor: PostgresExecutor, version: string): Promise<void> {
  await executor.query(`INSERT INTO public.schema_migrations (version) VALUES ($1)`, [version]);
}

export function listRegisteredMigrations(): Migration[] {
  return [...registeredMigrations];
}

export function getAppliedMigrationVersions(
  target: { driver: 'sqlite'; db: Database.Database }
): string[];
export function getAppliedMigrationVersions(
  target: { driver: 'postgres'; executor: PostgresExecutor }
): Promise<string[]>;
export function getAppliedMigrationVersions(
  target: MigrationTarget
): string[] | Promise<string[]> {
  if (target.driver === 'sqlite') {
    return getSqliteAppliedVersions(target.db);
  }
  return getPostgresAppliedVersions(target.executor);
}

export async function getAppliedMigrationVersionsAsync(
  target: MigrationTarget
): Promise<string[]> {
  if (target.driver === 'sqlite') {
    return getSqliteAppliedVersions(target.db);
  }
  return getPostgresAppliedVersions(target.executor);
}

export function runMigrations(
  target: { driver: 'sqlite'; db: Database.Database }
): MigrationRunResult;
export function runMigrations(
  target: { driver: 'postgres'; executor: PostgresExecutor }
): Promise<MigrationRunResult>;
export function runMigrations(
  target: MigrationTarget
): MigrationRunResult | Promise<MigrationRunResult> {
  if (target.driver === 'sqlite') {
    return runSqliteMigrations(target.db);
  }

  return runPostgresMigrations(target.executor);
}

export async function runMigrationsAsync(target: MigrationTarget): Promise<MigrationRunResult> {
  if (target.driver === 'sqlite') {
    return runSqliteMigrations(target.db);
  }
  return runPostgresMigrations(target.executor);
}

function runSqliteMigrations(db: Database.Database): MigrationRunResult {
  const applied: string[] = [];
  const skipped: string[] = [];
  const alreadyApplied = new Set(getSqliteAppliedVersions(db));

  const run = db.transaction(() => {
    for (const migration of registeredMigrations) {
      if (alreadyApplied.has(migration.version)) {
        skipped.push(migration.version);
        continue;
      }

      const maybePromise = migration.up({ driver: 'sqlite', db });
      if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
        throw new Error(
          `SQLite migration ${migration.version} returned a Promise; SQLite migrations must be synchronous`
        );
      }

      markSqliteApplied(db, migration.version);
      applied.push(migration.version);
    }
  });

  run();
  return { applied, skipped };
}

async function runPostgresMigrationsOnClient(
  executor: PostgresExecutor
): Promise<MigrationRunResult> {
  const applied: string[] = [];
  const skipped: string[] = [];

  await executor.query(`SET search_path TO public`);

  const alreadyApplied = new Set(await getPostgresAppliedVersions(executor));

  for (const migration of registeredMigrations) {
    if (alreadyApplied.has(migration.version)) {
      skipped.push(migration.version);
      continue;
    }

    await executor.query(`SET search_path TO public`);
    await migration.up({ driver: 'postgres', executor });
    await markPostgresApplied(executor, migration.version);
    applied.push(migration.version);
  }

  return { applied, skipped };
}

async function runPostgresMigrations(executor: PostgresExecutor): Promise<MigrationRunResult> {
  // Neon/pg pools can route consecutive queries to different backends. Pin DDL
  // to one client so CREATE/ALTER/INSERT into schema_migrations stay coherent.
  if (!isPool(executor)) {
    return runPostgresMigrationsOnClient(executor);
  }

  const client = await executor.connect();
  try {
    return await runPostgresMigrationsOnClient(client);
  } finally {
    client.release();
  }
}

export function ensureSqliteMigrations(db: Database.Database): MigrationRunResult {
  return runSqliteMigrations(db);
}

export async function ensurePostgresMigrations(
  executor: PostgresExecutor
): Promise<MigrationRunResult> {
  return runPostgresMigrations(executor);
}

export type { Migration, MigrationDriver, MigrationRunResult, MigrationTarget };
