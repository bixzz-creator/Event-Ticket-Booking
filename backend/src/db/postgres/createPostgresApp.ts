import type { Express } from 'express';
import { PostgresNotImplementedError } from './errors';

/**
 * Builds an Express app whose data layer is PostgreSQL.
 * Red phase: not wired yet — callers must not fall back to the SQLite app.
 */
export function createPostgresApp(): Express {
  throw new PostgresNotImplementedError('Express API integration');
}
