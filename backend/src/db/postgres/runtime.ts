export type DatabaseDriverName = 'sqlite' | 'postgres';

export class PostgresConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PostgresConfigError';
  }
}

export function isProductionEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV?.trim().toLowerCase() === 'production';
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

function assertPostgresUrl(connectionString: string, label: string): string {
  if (!/^postgres(ql)?:\/\//i.test(connectionString)) {
    throw new PostgresConfigError(
      `${label} must be a postgres:// or postgresql:// URL.`
    );
  }
  return connectionString;
}

/**
 * Production Neon / Render connection string.
 * Uses DATABASE_URL only — never TEST_DATABASE_URL, never DB_PATH.
 */
export function resolveProductionPostgresConnectionString(
  env: NodeJS.ProcessEnv = process.env
): string {
  const productionUrl = env.DATABASE_URL?.trim();
  if (!productionUrl) {
    throw new PostgresConfigError(
      'PostgreSQL production mode requires DATABASE_URL. TEST_DATABASE_URL and DB_PATH/SQLite cannot be used.'
    );
  }

  return assertPostgresUrl(productionUrl, 'DATABASE_URL');
}

/**
 * Resolves the Postgres connection string for API mode.
 * Production: DATABASE_URL only.
 * Non-production: prefers TEST_DATABASE_URL (isolated tests) over DATABASE_URL.
 * Never reads DB_PATH / SQLite paths.
 */
export function resolvePostgresApiConnectionString(
  env: NodeJS.ProcessEnv = process.env
): string {
  if (isProductionEnv(env)) {
    return resolveProductionPostgresConnectionString(env);
  }

  const testUrl = env.TEST_DATABASE_URL?.trim();
  const productionUrl = env.DATABASE_URL?.trim();
  const connectionString = testUrl || productionUrl;

  if (!connectionString) {
    throw new PostgresConfigError(
      'PostgreSQL API mode requires TEST_DATABASE_URL or DATABASE_URL. DB_PATH/SQLite cannot be used as a fallback.'
    );
  }

  return assertPostgresUrl(
    connectionString,
    testUrl ? 'TEST_DATABASE_URL' : 'DATABASE_URL'
  );
}

/**
 * Hard-fails if production PostgreSQL mode is misconfigured or would use SQLite / TEST_DATABASE_URL.
 */
export function assertPostgresProductionMode(env: NodeJS.ProcessEnv = process.env): void {
  const driver = getConfiguredDatabaseDriver(env);
  if (driver !== 'postgres') {
    throw new PostgresConfigError(
      'PostgreSQL production mode requires DATABASE_DRIVER=postgres. Refusing to continue with SQLite.'
    );
  }

  resolveProductionPostgresConnectionString(env);
}

/**
 * Hard-fails if PostgreSQL API mode would silently use SQLite (DB_PATH / better-sqlite3).
 * In production this also enforces DATABASE_URL-only resolution.
 */
export function assertPostgresApiMode(env: NodeJS.ProcessEnv = process.env): void {
  const driver = getConfiguredDatabaseDriver(env);
  if (driver !== 'postgres') {
    throw new PostgresConfigError(
      'PostgreSQL API mode requires DATABASE_DRIVER=postgres. Refusing to continue with SQLite.'
    );
  }

  // Connection string must be resolvable; production never accepts TEST_DATABASE_URL.
  resolvePostgresApiConnectionString(env);
}
