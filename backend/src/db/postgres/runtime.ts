export type DatabaseDriverName = 'sqlite' | 'postgres';

export class PostgresConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PostgresConfigError';
  }
}

/**
 * Resolves which database driver the HTTP API should use.
 * Explicit DATABASE_DRIVER wins; otherwise defaults to sqlite for legacy createApp().
 */
export function getConfiguredDatabaseDriver(
  env: NodeJS.ProcessEnv = process.env
): DatabaseDriverName {
  const explicit = env.DATABASE_DRIVER?.trim().toLowerCase();
  if (explicit === 'postgres' || explicit === 'postgresql') {
    return 'postgres';
  }
  if (explicit === 'sqlite') {
    return 'sqlite';
  }
  return 'sqlite';
}

/**
 * Resolves the Postgres connection string for API mode.
 * Prefers TEST_DATABASE_URL (isolated tests) over DATABASE_URL.
 * Never reads DB_PATH / SQLite paths.
 */
export function resolvePostgresApiConnectionString(
  env: NodeJS.ProcessEnv = process.env
): string {
  const testUrl = env.TEST_DATABASE_URL?.trim();
  const productionUrl = env.DATABASE_URL?.trim();
  const connectionString = testUrl || productionUrl;

  if (!connectionString) {
    throw new PostgresConfigError(
      'PostgreSQL API mode requires TEST_DATABASE_URL or DATABASE_URL. DB_PATH/SQLite cannot be used as a fallback.'
    );
  }

  if (!/^postgres(ql)?:\/\//i.test(connectionString)) {
    throw new PostgresConfigError(
      'PostgreSQL API connection string must be a postgres:// or postgresql:// URL.'
    );
  }

  return connectionString;
}

/**
 * Hard-fails if PostgreSQL API mode would silently use SQLite (DB_PATH / better-sqlite3).
 */
export function assertPostgresApiMode(env: NodeJS.ProcessEnv = process.env): void {
  const driver = getConfiguredDatabaseDriver(env);
  if (driver !== 'postgres') {
    throw new PostgresConfigError(
      'PostgreSQL API mode requires DATABASE_DRIVER=postgres. Refusing to continue with SQLite.'
    );
  }

  // Connection string must be resolvable; this also rejects missing Postgres config.
  resolvePostgresApiConnectionString(env);

  // DB_PATH may linger in the environment, but Postgres mode must never consume it.
  if (env.DB_PATH?.trim() && !env.TEST_DATABASE_URL?.trim() && !env.DATABASE_URL?.trim()) {
    throw new PostgresConfigError(
      'PostgreSQL API mode cannot fall back to DB_PATH/SQLite. Provide TEST_DATABASE_URL or DATABASE_URL.'
    );
  }
}
