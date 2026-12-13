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
    `eventhub-p6-migration-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
  );
}

describe('Phase 6 notifications and support migrations (SQLite)', () => {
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

  it('registers Phase 6 notifications and support migration version', () => {
    const versions = listRegisteredMigrations().map((migration) => migration.version);
    expect(versions).toContain('005_phase6_notifications_support');
  });

  it('creates notifications, delivery logs, help FAQs and support ticket tables with seed FAQs', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);

    const result = runMigrations({ driver: 'sqlite', db });
    expect(result.applied).toEqual(
      expect.arrayContaining(['005_phase6_notifications_support'])
    );
    expect(getAppliedMigrationVersions({ driver: 'sqlite', db })).toContain(
      '005_phase6_notifications_support'
    );

    const tables = (
      db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as Array<{
        name: string;
      }>
    ).map((table) => table.name);

    expect(tables).toEqual(
      expect.arrayContaining([
        'notifications',
        'notification_delivery_logs',
        'help_faqs',
        'support_tickets',
        'support_ticket_messages',
      ])
    );

    const notificationColumns = (
      db.prepare(`PRAGMA table_info(notifications)`).all() as Array<{ name: string }>
    ).map((column) => column.name);
    expect(notificationColumns).toEqual(
      expect.arrayContaining([
        'id',
        'user_id',
        'type',
        'title',
        'message',
        'metadata_json',
        'is_read',
        'created_at',
      ])
    );

    const deliveryColumns = (
      db.prepare(`PRAGMA table_info(notification_delivery_logs)`).all() as Array<{
        name: string;
      }>
    ).map((column) => column.name);
    expect(deliveryColumns).toEqual(
      expect.arrayContaining([
        'id',
        'notification_id',
        'user_id',
        'channel',
        'recipient',
        'subject_or_preview',
        'body',
        'status',
        'is_simulated',
        'created_at',
      ])
    );

    const faqCount = (
      db.prepare(`SELECT COUNT(*) AS count FROM help_faqs`).get() as { count: number }
    ).count;
    expect(faqCount).toBeGreaterThanOrEqual(5);

    db.close();
  });

  it('is idempotent and preserves existing notification rows when re-run', () => {
    const dbPath = createTempSqlitePath();
    tempPaths.push(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    initializeSchema(db);
    runMigrations({ driver: 'sqlite', db });

    db.prepare(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Keep Me', 'keep-p6@example.com', 'hash', 'user')`
    ).run();
    const userId = (
      db.prepare(`SELECT id FROM users WHERE email = ?`).get('keep-p6@example.com') as {
        id: number;
      }
    ).id;

    db.prepare(
      `INSERT INTO notifications (user_id, type, title, message, metadata_json, is_read)
       VALUES (?, 'booking_confirmed', 'Booking confirmed', 'Your booking is confirmed.', '{}', 0)`
    ).run(userId);

    const faqCountBefore = (
      db.prepare(`SELECT COUNT(*) AS count FROM help_faqs`).get() as { count: number }
    ).count;

    const second = runMigrations({ driver: 'sqlite', db });
    expect(second.applied).toEqual([]);
    expect(second.skipped).toEqual(
      expect.arrayContaining(['005_phase6_notifications_support'])
    );

    const notification = db
      .prepare(`SELECT title FROM notifications WHERE user_id = ?`)
      .get(userId) as { title: string };
    expect(notification.title).toBe('Booking confirmed');

    const faqCountAfter = (
      db.prepare(`SELECT COUNT(*) AS count FROM help_faqs`).get() as { count: number }
    ).count;
    expect(faqCountAfter).toBe(faqCountBefore);

    db.close();
  });
});
