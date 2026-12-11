import { loadEnv } from '../config/loadEnv';
import { DEMO_EVENTS } from '../data/demoEvents';
import { closeDatabase, getDatabase } from '../db/database';
import {
  createEvent as createSqliteEvent,
  findEventByCode as findSqliteEventByCode,
} from '../db/eventRepository';
import { createPostgresPool } from '../db/postgres/client';
import {
  createEvent as createPostgresEvent,
  findEventByCode as findPostgresEventByCode,
} from '../db/postgres/eventRepository';
import {
  assertPostgresApiMode,
  assertPostgresProductionMode,
  getConfiguredDatabaseDriver,
  isProductionEnv,
  resolvePostgresApiConnectionString,
} from '../db/postgres/runtime';
import { initializePostgresSchema } from '../db/postgres/schema';

loadEnv();

async function seedDemoEventsSqlite(): Promise<{ createdCount: number; skippedCount: number }> {
  getDatabase();

  let createdCount = 0;
  let skippedCount = 0;

  for (const event of DEMO_EVENTS) {
    const existing = findSqliteEventByCode(event.eventCode);
    if (existing) {
      skippedCount += 1;
      continue;
    }

    createSqliteEvent(event);
    createdCount += 1;
  }

  return { createdCount, skippedCount };
}

async function seedDemoEventsPostgres(): Promise<{ createdCount: number; skippedCount: number }> {
  if (isProductionEnv()) {
    assertPostgresProductionMode();
  } else {
    assertPostgresApiMode();
  }

  const pool = createPostgresPool(resolvePostgresApiConnectionString(), {
    max: 2,
    connectionTimeoutMillis: 20000,
  });

  try {
    await initializePostgresSchema(pool);

    let createdCount = 0;
    let skippedCount = 0;

    for (const event of DEMO_EVENTS) {
      const existing = await findPostgresEventByCode(pool, event.eventCode);
      if (existing) {
        skippedCount += 1;
        continue;
      }

      await createPostgresEvent(pool, event);
      createdCount += 1;
    }

    return { createdCount, skippedCount };
  } finally {
    await pool.end();
  }
}

async function seedDemoEvents(): Promise<void> {
  const driver = getConfiguredDatabaseDriver();

  try {
    const result =
      driver === 'postgres' ? await seedDemoEventsPostgres() : await seedDemoEventsSqlite();

    console.log(
      `Demo events seed complete (${driver}): ${result.createdCount} created, ${result.skippedCount} already existed.`
    );
  } finally {
    if (driver !== 'postgres') {
      closeDatabase();
    }
  }
}

void seedDemoEvents().catch((error) => {
  console.error('Failed to seed demo events:', error);
  process.exitCode = 1;
});
