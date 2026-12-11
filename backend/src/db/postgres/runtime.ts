import { PostgresNotImplementedError } from './errors';

export type DatabaseDriverName = 'sqlite' | 'postgres';

/**
 * Resolves which database driver the HTTP API should use.
 * Red phase: PostgreSQL mode selection is not implemented yet.
 */
export function getConfiguredDatabaseDriver(
  _env: NodeJS.ProcessEnv = process.env
): DatabaseDriverName {
  throw new PostgresNotImplementedError('database driver selection');
}

/**
 * Hard-fails if PostgreSQL API mode would silently use SQLite (DB_PATH / better-sqlite3).
 * Red phase: assertion helper is not implemented yet.
 */
export function assertPostgresApiMode(_env: NodeJS.ProcessEnv = process.env): void {
  throw new PostgresNotImplementedError('PostgreSQL API mode assertion');
}
