import { Pool, type PoolConfig } from 'pg';

/**
 * Creates a pg Pool for PostgreSQL access.
 * Callers must supply an explicit connectionString (e.g. TEST_DATABASE_URL in tests).
 */
export function createPostgresPool(connectionString: string, config: PoolConfig = {}): Pool {
  if (!connectionString.trim()) {
    throw new Error('A PostgreSQL connection string is required to create a pool.');
  }

  return new Pool({
    connectionString,
    max: config.max ?? 10,
    ssl: config.ssl ?? { rejectUnauthorized: true },
    connectionTimeoutMillis: config.connectionTimeoutMillis ?? 20000,
    idleTimeoutMillis: config.idleTimeoutMillis,
    ...config,
  });
}
