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
    `eventhub-p2-migration-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
  );
}

describe('Phase 2/3 seating and checkout migrations (SQLite)', () => {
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

  it('registers Phase 2 seating and checkout migration version', () => {
    const versions = listRegisteredMigrations().map((migration) => migration.version);
    expect(versions).toContain('002_phase2_seating_checkout');
  });

  it('adds seating_mode and creates seating, hold, promo and demo payment tables', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);

    const result = runMigrations({ driver: 'sqlite', db });
    expect(result.applied).toEqual(
      expect.arrayContaining(['001_phase1_event_metadata', '002_phase2_seating_checkout'])
    );
    expect(getAppliedMigrationVersions({ driver: 'sqlite', db })).toContain(
      '002_phase2_seating_checkout'
    );

    const eventColumns = (
      db.prepare(`PRAGMA table_info(events)`).all() as Array<{ name: string }>
    ).map((column) => column.name);
    expect(eventColumns).toEqual(
      expect.arrayContaining(['seating_mode', 'layout_config'])
    );

    const bookingColumns = (
      db.prepare(`PRAGMA table_info(bookings)`).all() as Array<{ name: string }>
    ).map((column) => column.name);
    expect(bookingColumns).toEqual(
      expect.arrayContaining([
        'hold_id',
        'promo_code',
        'discount_amount',
        'payment_status',
        'idempotency_key',
      ])
    );

    const tables = (
      db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as Array<{
        name: string;
      }>
    ).map((table) => table.name);

    expect(tables).toEqual(
      expect.arrayContaining([
        'ticket_categories',
        'seats',
        'seat_holds',
        'seat_hold_items',
        'promo_codes',
        'demo_payments',
        'booking_seats',
      ])
    );

    db.close();
  });

  it('is idempotent and preserves existing bookings when re-run', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);
    runMigrations({ driver: 'sqlite', db });

    db.prepare(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, ?)`
    ).run('Alice', 'alice-p2@example.com', 'hash', 'user');

    db.prepare(
      `INSERT INTO events (
         event_code, name, venue, category, event_date_time, ticket_price, available_seats
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run('EVT-P2-1', 'Legacy GA Night', 'Arena', 'Music', '2030-01-01T18:00:00.000Z', 500, 40);

    db.prepare(
      `INSERT INTO bookings (user_id, event_id, ticket_count, total_price, booking_date, status)
       VALUES (1, 1, 2, 1000, '2026-01-01T10:00:00.000Z', 'confirmed')`
    ).run();

    const second = runMigrations({ driver: 'sqlite', db });
    expect(second.applied).toEqual([]);
    expect(second.skipped).toEqual(
      expect.arrayContaining(['001_phase1_event_metadata', '002_phase2_seating_checkout'])
    );

    const booking = db.prepare(`SELECT ticket_count, total_price, status FROM bookings WHERE id = 1`).get() as {
      ticket_count: number;
      total_price: number;
      status: string;
    };
    expect(booking).toEqual({ ticket_count: 2, total_price: 1000, status: 'confirmed' });

    const mode = db.prepare(`SELECT seating_mode FROM events WHERE id = 1`).get() as {
      seating_mode: string;
    };
    expect(mode.seating_mode).toBe('ga');

    db.close();
  });
});
