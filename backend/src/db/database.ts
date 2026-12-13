import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { ensureSqliteMigrations } from './migrations/runner';
import { initializeSchema } from './schema';

export function createDatabase(dbPath?: string): Database.Database {
  const resolvedPath =
    dbPath ?? process.env.DB_PATH ?? path.resolve(__dirname, '../../data/database.sqlite');

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new Database(resolvedPath);
  db.pragma('foreign_keys = ON');
  initializeSchema(db);
  ensureSqliteMigrations(db);
  return db;
}

let defaultDb: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!defaultDb) {
    defaultDb = createDatabase();
  }
  return defaultDb;
}

export function closeDatabase(): void {
  if (defaultDb) {
    defaultDb.close();
    defaultDb = null;
  }
}
