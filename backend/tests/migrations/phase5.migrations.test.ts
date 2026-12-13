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
    `eventhub-p5-migration-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
  );
}

describe('Phase 5 user account migrations (SQLite)', () => {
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

  it('registers Phase 5 user account migration version', () => {
    const versions = listRegisteredMigrations().map((migration) => migration.version);
    expect(versions).toContain('004_phase5_user_account');
  });

  it('adds preference columns on users and creates reviews table', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);

    const result = runMigrations({ driver: 'sqlite', db });
    expect(result.applied).toEqual(
      expect.arrayContaining(['004_phase5_user_account'])
    );
    expect(getAppliedMigrationVersions({ driver: 'sqlite', db })).toContain(
      '004_phase5_user_account'
    );

    const userColumns = (
      db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>
    ).map((column) => column.name);
    expect(userColumns).toEqual(
      expect.arrayContaining(['preferred_city', 'favorite_categories'])
    );

    const tables = (
      db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as Array<{
        name: string;
      }>
    ).map((table) => table.name);
    expect(tables).toContain('reviews');

    const reviewColumns = (
      db.prepare(`PRAGMA table_info(reviews)`).all() as Array<{ name: string }>
    ).map((column) => column.name);
    expect(reviewColumns).toEqual(
      expect.arrayContaining([
        'id',
        'user_id',
        'event_id',
        'rating',
        'body',
        'moderation_status',
        'created_at',
        'updated_at',
      ])
    );

    db.close();
  });

  it('is idempotent and preserves existing users when re-run', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);
    runMigrations({ driver: 'sqlite', db });

    db.prepare(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Keep Me', 'keep@example.com', 'hash', 'user')`
    ).run();

    const second = runMigrations({ driver: 'sqlite', db });
    expect(second.applied).toEqual([]);
    expect(second.skipped).toEqual(
      expect.arrayContaining(['004_phase5_user_account'])
    );

    const user = db
      .prepare(`SELECT name, preferred_city FROM users WHERE email = ?`)
      .get('keep@example.com') as { name: string; preferred_city: string | null };
    expect(user.name).toBe('Keep Me');
    expect(user.preferred_city).toBeNull();

    db.close();
  });
});
