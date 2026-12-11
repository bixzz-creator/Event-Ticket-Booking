import type { Express } from 'express';
import type { Pool } from 'pg';
import { createApp } from './app';
import { closeDatabase, getDatabase } from './db/database';
import { createPostgresPool } from './db/postgres/client';
import { createPostgresApp } from './db/postgres/createPostgresApp';
import {
  assertPostgresApiMode,
  assertPostgresProductionMode,
  getConfiguredDatabaseDriver,
  isProductionEnv,
  resolvePostgresApiConnectionString,
  type DatabaseDriverName,
} from './db/postgres/runtime';
import { initializePostgresSchema } from './db/postgres/schema';

export interface ConfiguredApp {
  app: Express;
  driver: DatabaseDriverName;
  pool?: Pool;
  shutdown: () => Promise<void>;
}

/**
 * Builds the HTTP app for the configured database driver.
 * PostgreSQL: initializes schema with CREATE IF NOT EXISTS (never drops data).
 * Production PostgreSQL: DATABASE_URL only; never TEST_DATABASE_URL or SQLite fallback.
 */
export async function createConfiguredApp(
  env: NodeJS.ProcessEnv = process.env
): Promise<ConfiguredApp> {
  const driver = getConfiguredDatabaseDriver(env);

  if (driver === 'postgres') {
    if (isProductionEnv(env)) {
      assertPostgresProductionMode(env);
    } else {
      assertPostgresApiMode(env);
    }

    const connectionString = resolvePostgresApiConnectionString(env);
    const pool = createPostgresPool(connectionString, {
      max: 10,
      connectionTimeoutMillis: 20000,
      idleTimeoutMillis: 30000,
    });

    try {
      await initializePostgresSchema(pool);
      const app = createPostgresApp(pool);
      return {
        app,
        driver: 'postgres',
        pool,
        shutdown: async () => {
          await pool.end();
        },
      };
    } catch (error) {
      await pool.end().catch(() => undefined);
      throw error;
    }
  }

  const app = createApp();
  getDatabase();

  return {
    app,
    driver: 'sqlite',
    shutdown: async () => {
      closeDatabase();
    },
  };
}
