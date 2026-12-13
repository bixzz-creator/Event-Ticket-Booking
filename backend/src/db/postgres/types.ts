import type { Pool, PoolClient } from 'pg';

export type PostgresExecutor = Pool | PoolClient;

export function isPool(executor: PostgresExecutor): executor is Pool {
  // Pool exposes totalCount; pg.Client also has connect()/end() and must not be treated as a Pool.
  return typeof (executor as Pool).connect === 'function' && 'totalCount' in executor;
}

/**
 * Runs work in a single transaction. Acquires a pool client when needed and
 * always releases it afterward (even when the work function throws).
 */
export async function withTransaction<T>(
  db: PostgresExecutor,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  if (!isPool(db)) {
    await db.query('BEGIN');
    try {
      const result = await fn(db);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await db.query('ROLLBACK');
      } catch {
        // Prefer the original business/query error over a rollback failure.
      }
      throw error;
    }
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    try {
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Prefer the original business/query error over a rollback failure.
      }
      throw error;
    }
  } finally {
    client.release();
  }
}
