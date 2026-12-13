import type Database from 'better-sqlite3';
import { loadEnv } from '../config/loadEnv';
import { PHASE1_DEMO_EVENTS } from '../data/phase1DemoEvents';
import { closeDatabase, createDatabase, getDatabase } from '../db/database';
import { createPostgresPool } from '../db/postgres/client';
import {
  assertPostgresApiMode,
  getConfiguredDatabaseDriver,
  isProductionEnv,
  resolvePostgresApiConnectionString,
} from '../db/postgres/runtime';
import { initializePostgresSchema } from '../db/postgres/schema';

export interface SeedPhase1Result {
  createdCount: number;
  skippedCount: number;
}

export function seedPhase1DemoContent(db: Database.Database): SeedPhase1Result {
  let createdCount = 0;
  let skippedCount = 0;

  const insert = db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category, event_date_time, ticket_price, available_seats,
      city, description, cover_image_url, gallery_images, organizer_name, organizer_info,
      performers, duration_minutes, age_restriction, rules, cancellation_policy,
      accessibility_info, faqs, is_featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const find = db.prepare(`SELECT id FROM events WHERE event_code = ?`);

  for (const event of PHASE1_DEMO_EVENTS) {
    const existing = find.get(event.eventCode) as { id: number } | undefined;
    if (existing) {
      skippedCount += 1;
      continue;
    }

    insert.run(
      event.eventCode,
      event.name,
      event.venue,
      event.category,
      event.eventDateTime,
      event.ticketPrice,
      event.availableSeats,
      event.city,
      event.description,
      event.coverImageUrl,
      JSON.stringify(event.galleryImages),
      event.organizerName,
      event.organizerInfo,
      JSON.stringify(event.performers),
      event.durationMinutes,
      event.ageRestriction,
      event.rules,
      event.cancellationPolicy,
      event.accessibilityInfo,
      JSON.stringify(event.faqs),
      event.isFeatured ? 1 : 0
    );
    createdCount += 1;
  }

  return { createdCount, skippedCount };
}

async function seedPhase1DemoContentPostgres(): Promise<SeedPhase1Result> {
  if (isProductionEnv()) {
    throw new Error('Refusing to seed Phase 1 demo content against production.');
  }

  assertPostgresApiMode();
  const pool = createPostgresPool(resolvePostgresApiConnectionString(), {
    max: 2,
    connectionTimeoutMillis: 20000,
  });

  try {
    await initializePostgresSchema(pool);
    let createdCount = 0;
    let skippedCount = 0;

    for (const event of PHASE1_DEMO_EVENTS) {
      const existing = await pool.query(`SELECT id FROM events WHERE event_code = $1`, [
        event.eventCode,
      ]);
      if (existing.rows[0]) {
        skippedCount += 1;
        continue;
      }

      await pool.query(
        `INSERT INTO events (
           event_code, name, venue, category, event_date_time, ticket_price, available_seats,
           city, description, cover_image_url, gallery_images, organizer_name, organizer_info,
           performers, duration_minutes, age_restriction, rules, cancellation_policy,
           accessibility_info, faqs, is_featured
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21
         )`,
        [
          event.eventCode,
          event.name,
          event.venue,
          event.category,
          event.eventDateTime,
          event.ticketPrice,
          event.availableSeats,
          event.city,
          event.description,
          event.coverImageUrl,
          JSON.stringify(event.galleryImages),
          event.organizerName,
          event.organizerInfo,
          JSON.stringify(event.performers),
          event.durationMinutes,
          event.ageRestriction,
          event.rules,
          event.cancellationPolicy,
          event.accessibilityInfo,
          JSON.stringify(event.faqs),
          event.isFeatured,
        ]
      );
      createdCount += 1;
    }

    return { createdCount, skippedCount };
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  loadEnv();
  const driver = getConfiguredDatabaseDriver();

  if (driver === 'postgres') {
    const result = await seedPhase1DemoContentPostgres();
    console.log(
      `Phase 1 demo seed (postgres): created=${result.createdCount} skipped=${result.skippedCount}`
    );
    return;
  }

  createDatabase();
  const result = seedPhase1DemoContent(getDatabase());
  console.log(
    `Phase 1 demo seed (sqlite): created=${result.createdCount} skipped=${result.skippedCount}`
  );
  closeDatabase();
}

if (require.main === module) {
  void main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
