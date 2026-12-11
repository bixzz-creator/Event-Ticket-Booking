import {
  assertDestructiveSchemaTarget,
  resetPostgresSchema,
  UnsafeSchemaOperationError,
} from '../../src/db/postgres/schema';
import type { PostgresExecutor } from '../../src/db/postgres/types';

function fakeExecutor(database: string): PostgresExecutor {
  return {
    query: async () => ({
      rows: [{ database }],
      rowCount: 1,
      command: 'SELECT',
      oid: 0,
      fields: [],
    }),
  } as unknown as PostgresExecutor;
}

describe('PostgreSQL destructive schema safety', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalPooledUrl = process.env.DATABASE_URL_POOLED;

  afterEach(() => {
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }

    if (originalPooledUrl === undefined) {
      delete process.env.DATABASE_URL_POOLED;
    } else {
      process.env.DATABASE_URL_POOLED = originalPooledUrl;
    }
  });

  it('refuses destructive schema operations on production database names', async () => {
    await expect(assertDestructiveSchemaTarget(fakeExecutor('neondb'))).rejects.toBeInstanceOf(
      UnsafeSchemaOperationError
    );
    await expect(resetPostgresSchema(fakeExecutor('neondb'))).rejects.toThrow(
      /Only "eventhub_test" is allowed/
    );
  });

  it('refuses when current database name matches DATABASE_URL even if named eventhub_test', async () => {
    process.env.DATABASE_URL =
      'postgresql://fixture-user:fixture-pass@ep-prod.example.test/eventhub_test?sslmode=require';
    delete process.env.DATABASE_URL_POOLED;

    await expect(assertDestructiveSchemaTarget(fakeExecutor('eventhub_test'))).rejects.toThrow(
      /matches a production DATABASE_URL target/
    );
  });

  it('allows destructive schema operations on isolated eventhub_test', async () => {
    process.env.DATABASE_URL =
      'postgresql://fixture-user:fixture-pass@ep-prod.example.test/neondb?sslmode=require';
    process.env.DATABASE_URL_POOLED =
      'postgresql://fixture-user:fixture-pass@ep-prod-pooler.example.test/neondb?sslmode=require';

    await expect(assertDestructiveSchemaTarget(fakeExecutor('eventhub_test'))).resolves.toBeUndefined();
  });
});
