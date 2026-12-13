import {
  closeTestPool,
  getTestPool,
  REQUIRED_TEST_DATABASE_NAME,
  resolveTestDatabaseUrl,
  UnsafeTestDatabaseError,
} from './pgTestEnv';

describe('PostgreSQL TEST_DATABASE_URL safety harness', () => {
  // Fixture URLs only — not real Neon credentials.
  const productionDirect =
    'postgresql://fixture-user:fixture-pass@ep-prod-123.example.test/neondb?sslmode=require';
  const productionPooled =
    'postgresql://fixture-user:fixture-pass@ep-prod-123-pooler.example.test/neondb?sslmode=require&channel_binding=require';
  const isolatedTest =
    'postgresql://fixture-user:fixture-pass@ep-prod-123.example.test/eventhub_test?sslmode=require';

  it(`requires TEST_DATABASE_URL to target only ${REQUIRED_TEST_DATABASE_NAME}`, () => {
    expect(() =>
      resolveTestDatabaseUrl({
        DATABASE_URL: productionDirect,
        DATABASE_URL_POOLED: productionPooled,
        TEST_DATABASE_URL:
          'postgresql://fixture-user:fixture-pass@ep-prod-123.example.test/neondb?sslmode=require',
      })
    ).toThrow(UnsafeTestDatabaseError);

    expect(() =>
      resolveTestDatabaseUrl({
        DATABASE_URL: productionDirect,
        DATABASE_URL_POOLED: productionPooled,
        TEST_DATABASE_URL:
          'postgresql://fixture-user:fixture-pass@ep-other.example.test/neondb?sslmode=require',
      })
    ).toThrow(/eventhub_test/);
  });

  it('blocks TEST_DATABASE_URL when it equals the direct production URL', () => {
    expect(() =>
      resolveTestDatabaseUrl({
        DATABASE_URL: isolatedTest,
        DATABASE_URL_POOLED: productionPooled,
        TEST_DATABASE_URL: isolatedTest,
      })
    ).toThrow(/must not equal DATABASE_URL or DATABASE_URL_POOLED/);
  });

  it('blocks TEST_DATABASE_URL when it equals the pooled production URL', () => {
    const pooledTestMistakenly =
      'postgresql://fixture-user:fixture-pass@ep-prod-123-pooler.example.test/eventhub_test?sslmode=require';

    expect(() =>
      resolveTestDatabaseUrl({
        DATABASE_URL: productionDirect,
        DATABASE_URL_POOLED: pooledTestMistakenly,
        TEST_DATABASE_URL: pooledTestMistakenly,
      })
    ).toThrow(/must not equal DATABASE_URL or DATABASE_URL_POOLED/);
  });

  it('blocks production host+database identity even when query strings differ', () => {
    expect(() =>
      resolveTestDatabaseUrl({
        DATABASE_URL: productionDirect,
        DATABASE_URL_POOLED: productionPooled,
        TEST_DATABASE_URL:
          'postgresql://fixture-user:fixture-pass@ep-prod-123.example.test/neondb?sslmode=require&channel_binding=require',
      })
    ).toThrow(UnsafeTestDatabaseError);
  });

  it('allows an isolated eventhub_test URL while both direct and pooled production URLs differ', () => {
    const resolved = resolveTestDatabaseUrl({
      DATABASE_URL: productionDirect,
      DATABASE_URL_POOLED: productionPooled,
      TEST_DATABASE_URL: isolatedTest,
    });

    expect(resolved).toContain(`/${REQUIRED_TEST_DATABASE_NAME}`);
    expect(resolved).not.toContain('neondb');
    expect(resolved).not.toEqual(productionDirect);
    expect(resolved).not.toEqual(productionPooled);
  });

  it('closes the shared test pool so Jest can exit without forceExit', async () => {
    const pool = getTestPool() as {
      options: { allowExitOnIdle?: boolean };
      ended: boolean;
    };

    try {
      expect(pool.options.allowExitOnIdle).toBe(true);
    } finally {
      await closeTestPool();
    }

    expect(pool.ended).toBe(true);
  });
});
