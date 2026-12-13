import type Database from 'better-sqlite3';
import type { PostgresExecutor } from '../postgres/types';

export type MigrationDriver = 'sqlite' | 'postgres';

export interface MigrationContext {
  driver: MigrationDriver;
  db?: Database.Database;
  executor?: PostgresExecutor;
}

export interface Migration {
  version: string;
  description: string;
  up: (context: MigrationContext) => void | Promise<void>;
}

export interface MigrationRunResult {
  applied: string[];
  skipped: string[];
}

export type MigrationTarget =
  | { driver: 'sqlite'; db: Database.Database }
  | { driver: 'postgres'; executor: PostgresExecutor };
