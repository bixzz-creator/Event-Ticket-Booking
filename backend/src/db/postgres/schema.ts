import type { Pool, PoolClient } from 'pg';
import { PostgresNotImplementedError } from './errors';

export type PostgresExecutor = Pool | PoolClient;

/**
 * Creates EventHub tables/constraints on PostgreSQL.
 * Intentionally unimplemented in the Red phase.
 */
export async function initializePostgresSchema(_db: PostgresExecutor): Promise<void> {
  throw new PostgresNotImplementedError('schema initialization');
}

/**
 * Drops and recreates the EventHub schema for isolated integration tests.
 * Intentionally unimplemented in the Red phase.
 */
export async function resetPostgresSchema(_db: PostgresExecutor): Promise<void> {
  throw new PostgresNotImplementedError('schema reset');
}
