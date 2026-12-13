import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import {
  getAppliedMigrationVersions,
  listRegisteredMigrations,
  runMigrations,
} from '../../src/db/migrations/runner';
import { initializeSchema } from '../../src/db/schema';

function createTempSqlitePath(): string {
  return path.join(
    os.tmpdir(),
    `eventhub-p7-migration-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
  );
}

describe('Phase 7 admin analytics migrations (SQLite)', () => {
  const tempPaths: string[] = [];

  afterEach(() => {
    for (const filePath of tempPaths.splice(0)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore
      }
    }
  });

  it('registers Phase 7 admin analytics migration version', () => {
    const versions = listRegisteredMigrations().map((migration) => migration.version);
    expect(versions).toContain('006_phase7_admin_analytics');
  });

  it('creates audit_logs table for sensitive admin actions', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);

    const result = runMigrations({ driver: 'sqlite', db });
    expect(result.applied).toEqual(
      expect.arrayContaining(['006_phase7_admin_analytics'])
    );
    expect(getAppliedMigrationVersions({ driver: 'sqlite', db })).toContain(
      '006_phase7_admin_analytics'
    );

    const tables = (
      db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as Array<{
        name: string;
      }>
    ).map((table) => table.name);
    expect(tables).toContain('audit_logs');

    const columns = (
      db.prepare(`PRAGMA table_info(audit_logs)`).all() as Array<{ name: string }>
    ).map((column) => column.name);
    expect(columns).toEqual(
      expect.arrayContaining([
        'id',
        'admin_user_id',
        'action',
        'entity_type',
        'entity_id',
        'details_json',
        'created_at',
      ])
    );

    db.close();
  });

  it('is idempotent when re-run', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);
    runMigrations({ driver: 'sqlite', db });

    const second = runMigrations({ driver: 'sqlite', db });
    expect(second.applied).toEqual([]);
    expect(second.skipped).toEqual(
      expect.arrayContaining(['006_phase7_admin_analytics'])
    );

    db.close();
  });
});
