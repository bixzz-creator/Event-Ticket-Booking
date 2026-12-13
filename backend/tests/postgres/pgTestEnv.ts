import { Pool, type PoolClient } from 'pg';
import { loadEnv } from '../../src/config/loadEnv';
import { createPostgresPool } from '../../src/db/postgres/client';

loadEnv();

export const REQUIRED_TEST_DATABASE_NAME = 'eventhub_test';

export class UnsafeTestDatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeTestDatabaseError';
  }
}

function normalizeConnectionString(url: string): string {
  const parsed = new URL(url);
  // Ignore query-param differences (sslmode, channel_binding, pooling flags).
  parsed.search = '';
  parsed.hash = '';
  return parsed.toString().replace(/\/$/, '');
}

function databaseNameFromUrl(url: string): string {
  return new URL(url).pathname.replace(/^\//, '').replace(/\/$/, '') || '';
}

function hostFromUrl(url: string): string {
  return new URL(url).hostname.toLowerCase();
}

function endpointIdentity(url: string): string {
  return `${hostFromUrl(url)}/${databaseNameFromUrl(url)}`.toLowerCase();
}

/**
 * Resolves and validates TEST_DATABASE_URL so Postgres integration tests
 * can never target the production Neon database (direct or pooled).
 */
export function resolveTestDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env
): string {
  const testUrl = env.TEST_DATABASE_URL?.trim();
  if (!testUrl) {
    throw new UnsafeTestDatabaseError(
      'TEST_DATABASE_URL is required for PostgreSQL integration tests. Point it at the isolated eventhub_test database only.'
    );
  }

  if (!/^postgres(ql)?:\/\//i.test(testUrl)) {
    throw new UnsafeTestDatabaseError('TEST_DATABASE_URL must be a postgres:// or postgresql:// URL.');
  }

  let testDatabase: string;
  try {
    testDatabase = databaseNameFromUrl(testUrl);
  } catch {
    throw new UnsafeTestDatabaseError('TEST_DATABASE_URL is not a valid URL.');
  }

  if (testDatabase !== REQUIRED_TEST_DATABASE_NAME) {
    throw new UnsafeTestDatabaseError(
      `TEST_DATABASE_URL must target the isolated "${REQUIRED_TEST_DATABASE_NAME}" database (received "${testDatabase || '(empty)'}").`
    );
  }

  const productionCandidates = [env.DATABASE_URL, env.DATABASE_URL_POOLED]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value));

  const normalizedTest = normalizeConnectionString(testUrl);
  const testIdentity = endpointIdentity(testUrl);

  for (const productionUrl of productionCandidates) {
    if (testUrl === productionUrl) {
      throw new UnsafeTestDatabaseError(
        'TEST_DATABASE_URL must not equal DATABASE_URL or DATABASE_URL_POOLED.'
      );
    }

    try {
      if (normalizedTest === normalizeConnectionString(productionUrl)) {
        throw new UnsafeTestDatabaseError(
          'TEST_DATABASE_URL matches a production connection string after normalizing query parameters.'
        );
      }

      if (testIdentity === endpointIdentity(productionUrl)) {
        throw new UnsafeTestDatabaseError(
          'TEST_DATABASE_URL points at the same host and database as a production connection string.'
        );
      }

      // Extra guard: never allow the production database name even if hosts differ only by pooler subdomain.
      const productionDatabase = databaseNameFromUrl(productionUrl);
      const productionHost = hostFromUrl(productionUrl);
      const testHost = hostFromUrl(testUrl);
      const sameProjectHostFamily =
        productionHost === testHost ||
        productionHost.replace(/^[^.]+\./, '') === testHost.replace(/^[^.]+\./, '');

      if (sameProjectHostFamily && productionDatabase === testDatabase) {
        throw new UnsafeTestDatabaseError(
          'TEST_DATABASE_URL must not share the production database name on the same Neon project host family.'
        );
      }
    } catch (error) {
      if (error instanceof UnsafeTestDatabaseError) {
        throw error;
      }
      // Ignore URL parse differences for malformed production env values; equality checks above still apply.
    }
  }

  // Keep sslmode/channel_binding from .env — only comparisons above use normalized forms.
  return testUrl;
}

let sharedPool: Pool | null = null;

export function getTestPool(): Pool {
  if (!sharedPool) {
    sharedPool = createPostgresPool(resolveTestDatabaseUrl(), {
      // API tests need concurrent checkout (transactions + pool.query). Keep small.
      max: 3,
      connectionTimeoutMillis: 20000,
      // Idle Neon sockets must not keep the Jest worker alive after the suite.
      allowExitOnIdle: true,
      // Apply search_path at backend start — avoids empty search_path on Neon and
      // avoids racing SET queries in pool 'connect' handlers.
      options: '-c search_path=public',
    });
  }
  return sharedPool;
}

export async function withTestClient<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const pool = getTestPool();
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

export async function closeTestPool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end();
    sharedPool = null;
  }
}

export async function assertTestDatabaseConnectivity(): Promise<{
  database: string;
  user: string;
}> {
  return withTestClient(async (client) => {
    const result = await client.query<{ database: string; user: string }>(
      'SELECT current_database() AS database, current_user AS user'
    );
    const row = result.rows[0];
    if (!row?.database) {
      throw new UnsafeTestDatabaseError('Failed to read current_database() from TEST_DATABASE_URL.');
    }
    if (row.database !== REQUIRED_TEST_DATABASE_NAME) {
      throw new UnsafeTestDatabaseError(
        `Connected database must be "${REQUIRED_TEST_DATABASE_NAME}" (connected to "${row.database}").`
      );
    }
    return row;
  });
}
