import fs from 'fs';
import os from 'os';
import path from 'path';
import { closeDatabase, createDatabase } from '../src/db/database';
import { seedPhase1DemoContent } from '../src/scripts/seedPhase1DemoContent';

describe('Phase 1 demo content seed', () => {
  const tempPaths: string[] = [];

  afterEach(() => {
    closeDatabase();
    for (const filePath of tempPaths.splice(0)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore
      }
    }
  });

  it('inserts fictional Indian demo events idempotently without overwriting existing rows', () => {
    const dbPath = path.join(
      os.tmpdir(),
      `eventhub-phase1-seed-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
    );
    tempPaths.push(dbPath);
    process.env.DB_PATH = dbPath;

    const db = createDatabase(dbPath);
    db.prepare(
      `INSERT INTO events (
         event_code, name, venue, category, event_date_time, ticket_price, available_seats
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run('LEGACY-KEEP', 'Legacy Keep', 'Hall', 'Music', '2027-05-01T12:00:00.000Z', 100, 10);

    const first = seedPhase1DemoContent(db);
    expect(first.createdCount).toBeGreaterThan(5);

    const legacy = db
      .prepare(`SELECT name, event_date_time FROM events WHERE event_code = ?`)
      .get('LEGACY-KEEP') as { name: string; event_date_time: string };
    expect(legacy).toEqual({
      name: 'Legacy Keep',
      event_date_time: '2027-05-01T12:00:00.000Z',
    });

    const sample = db
      .prepare(
        `SELECT description, organizer_name, faqs, city FROM events WHERE event_code LIKE 'EH-P1-%' LIMIT 1`
      )
      .get() as {
      description: string;
      organizer_name: string;
      faqs: string;
      city: string;
    };
    expect(sample.description.toLowerCase()).toContain('fictional');
    expect(sample.organizer_name).toBeTruthy();
    expect(sample.faqs).toContain('question');
    expect(sample.city).toBeTruthy();

    const second = seedPhase1DemoContent(db);
    expect(second.createdCount).toBe(0);
    expect(second.skippedCount).toBe(first.createdCount);
  });
});
