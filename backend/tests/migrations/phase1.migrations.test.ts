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
    `eventhub-migration-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
  );
}

describe('Phase 1 migration framework (SQLite)', () => {
  const tempPaths: string[] = [];

  afterEach(() => {
    for (const filePath of tempPaths.splice(0)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore cleanup errors
      }
    }
  });

  it('registers at least one Phase 1 migration version', () => {
    const versions = listRegisteredMigrations().map((migration) => migration.version);
    expect(versions).toContain('001_phase1_event_metadata');
  });

  it('creates schema_migrations and applies Phase 1 event metadata columns on an empty database', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);

    const result = runMigrations({ driver: 'sqlite', db });
    expect(result.applied).toContain('001_phase1_event_metadata');
    expect(getAppliedMigrationVersions({ driver: 'sqlite', db })).toContain(
      '001_phase1_event_metadata'
    );

    const columns = db
      .prepare(`PRAGMA table_info(events)`)
      .all() as Array<{ name: string }>;
    const columnNames = columns.map((column) => column.name);

    expect(columnNames).toEqual(
      expect.arrayContaining([
        'city',
        'description',
        'cover_image_url',
        'gallery_images',
        'organizer_name',
        'organizer_info',
        'performers',
        'duration_minutes',
        'age_restriction',
        'rules',
        'cancellation_policy',
        'accessibility_info',
        'faqs',
        'is_featured',
      ])
    );

    const tables = db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`)
      .all() as Array<{ name: string }>;
    const tableNames = tables.map((table) => table.name);
    expect(tableNames).toEqual(
      expect.arrayContaining([
        'schema_migrations',
        'wishlists',
        'recently_viewed_events',
        'search_history',
      ])
    );

    db.close();
  });

  it('is idempotent and preserves existing event rows when re-run', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);

    db.prepare(
      `INSERT INTO events (
         event_code, name, venue, category, event_date_time, ticket_price, available_seats
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'LEGACY-001',
      'Legacy Concert',
      'Old Arena',
      'Music',
      '2027-09-01T14:00:00.000Z',
      499,
      40
    );

    const first = runMigrations({ driver: 'sqlite', db });
    expect(first.applied).toContain('001_phase1_event_metadata');

    const second = runMigrations({ driver: 'sqlite', db });
    expect(second.applied).toEqual([]);
    expect(second.skipped).toContain('001_phase1_event_metadata');

    const legacy = db
      .prepare(
        `SELECT event_code, name, event_date_time, ticket_price, available_seats, city, is_featured
         FROM events WHERE event_code = ?`
      )
      .get('LEGACY-001') as {
      event_code: string;
      name: string;
      event_date_time: string;
      ticket_price: number;
      available_seats: number;
      city: string | null;
      is_featured: number;
    };

    expect(legacy).toMatchObject({
      event_code: 'LEGACY-001',
      name: 'Legacy Concert',
      event_date_time: '2027-09-01T14:00:00.000Z',
      ticket_price: 499,
      available_seats: 40,
      is_featured: 0,
    });
    expect(legacy.city == null || legacy.city === '').toBe(true);

    db.close();
  });
});
