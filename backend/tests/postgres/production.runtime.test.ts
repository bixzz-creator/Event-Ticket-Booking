import request from 'supertest';
import { createConfiguredApp } from '../../src/bootstrap';
import { DEMO_EVENTS } from '../../src/data/demoEvents';
import {
  assertPostgresApiMode,
  assertPostgresProductionMode,
  getConfiguredDatabaseDriver,
  isProductionEnv,
  PostgresConfigError,
  resolvePostgresApiConnectionString,
  resolveProductionPostgresConnectionString,
} from '../../src/db/postgres/runtime';
import {
  initializePostgresSchema,
  resetPostgresSchema,
} from '../../src/db/postgres/schema';
import { createAdminUser, findUserByEmail } from '../../src/db/postgres/userRepository';
import {
  closeTestPool,
  getTestPool,
  REQUIRED_TEST_DATABASE_NAME,
  resolveTestDatabaseUrl,
} from './pgTestEnv';

describe('PostgreSQL production runtime selection and database isolation', () => {
  const productionUrl =
    'postgresql://fixture-user:fixture-pass@ep-prod.example.test/neondb?sslmode=require';
  const testUrl =
    'postgresql://fixture-user:fixture-pass@ep-test.example.test/eventhub_test?sslmode=require';

  describe('environment selection (no network)', () => {
    it('detects production from NODE_ENV', () => {
      expect(isProductionEnv({ NODE_ENV: 'production' })).toBe(true);
      expect(isProductionEnv({ NODE_ENV: 'test' })).toBe(false);
      expect(isProductionEnv({ NODE_ENV: 'development' })).toBe(false);
      expect(isProductionEnv({})).toBe(false);
    });

    it('uses DATABASE_URL only in production and ignores TEST_DATABASE_URL', () => {
      const resolved = resolveProductionPostgresConnectionString({
        NODE_ENV: 'production',
        DATABASE_DRIVER: 'postgres',
        DATABASE_URL: productionUrl,
        TEST_DATABASE_URL: testUrl,
        DB_PATH: ':memory:',
      });

      expect(resolved).toBe(productionUrl);
      expect(resolved).not.toContain(REQUIRED_TEST_DATABASE_NAME);
      expect(resolved).toContain('/neondb');
    });

    it('resolvePostgresApiConnectionString delegates to DATABASE_URL-only in production', () => {
      const resolved = resolvePostgresApiConnectionString({
        NODE_ENV: 'production',
        DATABASE_DRIVER: 'postgres',
        DATABASE_URL: productionUrl,
        TEST_DATABASE_URL: testUrl,
      });

      expect(resolved).toBe(productionUrl);
    });

    it('prefers TEST_DATABASE_URL outside production for isolated tests', () => {
      const resolved = resolvePostgresApiConnectionString({
        NODE_ENV: 'test',
        DATABASE_DRIVER: 'postgres',
        DATABASE_URL: productionUrl,
        TEST_DATABASE_URL: testUrl,
      });

      expect(resolved).toBe(testUrl);
      expect(resolved).toContain(`/${REQUIRED_TEST_DATABASE_NAME}`);
    });

    it('fails production postgres mode when DATABASE_URL is missing even if TEST_DATABASE_URL exists', () => {
      expect(() =>
        resolveProductionPostgresConnectionString({
          NODE_ENV: 'production',
          DATABASE_DRIVER: 'postgres',
          TEST_DATABASE_URL: testUrl,
          DB_PATH: './data/database.sqlite',
        })
      ).toThrow(PostgresConfigError);

      expect(() =>
        assertPostgresProductionMode({
          NODE_ENV: 'production',
          DATABASE_DRIVER: 'postgres',
          TEST_DATABASE_URL: testUrl,
          DB_PATH: './data/database.sqlite',
        })
      ).toThrow(/DATABASE_URL/);
    });

    it('refuses silent SQLite fallback in production postgres mode', () => {
      expect(() =>
        assertPostgresProductionMode({
          NODE_ENV: 'production',
          DATABASE_DRIVER: 'postgres',
          DB_PATH: './data/database.sqlite',
        })
      ).toThrow(PostgresConfigError);

      expect(() =>
        assertPostgresApiMode({
          NODE_ENV: 'production',
          DATABASE_DRIVER: 'postgres',
          DB_PATH: ':memory:',
        })
      ).toThrow(/DATABASE_URL/);
    });

    it('requires DATABASE_DRIVER=postgres for production postgres mode', () => {
      expect(() =>
        assertPostgresProductionMode({
          NODE_ENV: 'production',
          DATABASE_URL: productionUrl,
        })
      ).toThrow(/DATABASE_DRIVER=postgres/);

      expect(getConfiguredDatabaseDriver({ NODE_ENV: 'production' })).toBe('sqlite');
    });

    it('rejects non-postgres production connection strings', () => {
      expect(() =>
        resolveProductionPostgresConnectionString({
          NODE_ENV: 'production',
          DATABASE_URL: 'sqlite://./data/database.sqlite',
        })
      ).toThrow(/postgres:\/\/|postgresql:\/\//i);
    });
  });

  describe('safe schema initialization (eventhub_test only)', () => {
    beforeAll(() => {
      const url = resolveTestDatabaseUrl();
      expect(url).toContain(`/${REQUIRED_TEST_DATABASE_NAME}`);
      expect(url).not.toEqual(process.env.DATABASE_URL);
    });

    afterAll(async () => {
      await closeTestPool();
    });

    it('initializePostgresSchema is idempotent and never deletes existing rows', async () => {
      const pool = getTestPool();
      await resetPostgresSchema(pool);
      await initializePostgresSchema(pool);

      await createAdminUser(pool, {
        name: 'Keep Me',
        email: 'keepme@example.com',
        passwordHash: 'hash',
      });

      await initializePostgresSchema(pool);
      await initializePostgresSchema(pool);

      const existing = await findUserByEmail(pool, 'keepme@example.com');
      expect(existing).toMatchObject({
        email: 'keepme@example.com',
        role: 'admin',
        name: 'Keep Me',
      });

      const counts = await pool.query<{ users: number; events: number; bookings: number }>(
        `SELECT
           (SELECT count(*)::int FROM users) AS users,
           (SELECT count(*)::int FROM events) AS events,
           (SELECT count(*)::int FROM bookings) AS bookings`
      );
      expect(counts.rows[0]).toEqual({ users: 1, events: 0, bookings: 0 });
    });
  });

  describe('configured app bootstrap', () => {
    const originalEnv = {
      DATABASE_DRIVER: process.env.DATABASE_DRIVER,
      NODE_ENV: process.env.NODE_ENV,
      JWT_SECRET: process.env.JWT_SECRET,
      DB_PATH: process.env.DB_PATH,
    };

    afterEach(() => {
      if (originalEnv.DATABASE_DRIVER === undefined) {
        delete process.env.DATABASE_DRIVER;
      } else {
        process.env.DATABASE_DRIVER = originalEnv.DATABASE_DRIVER;
      }

      if (originalEnv.NODE_ENV === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = originalEnv.NODE_ENV;
      }

      if (originalEnv.JWT_SECRET === undefined) {
        delete process.env.JWT_SECRET;
      } else {
        process.env.JWT_SECRET = originalEnv.JWT_SECRET;
      }

      if (originalEnv.DB_PATH === undefined) {
        delete process.env.DB_PATH;
      } else {
        process.env.DB_PATH = originalEnv.DB_PATH;
      }
    });

    afterAll(async () => {
      await closeTestPool();
    });

    it('boots a PostgreSQL app when DATABASE_DRIVER=postgres (non-production uses TEST_DATABASE_URL)', async () => {
      process.env.DATABASE_DRIVER = 'postgres';
      process.env.NODE_ENV = 'test';
      process.env.JWT_SECRET = 'test-jwt-secret-key';
      delete process.env.DB_PATH;

      const { app, shutdown } = await createConfiguredApp();
      try {
        const health = await request(app).get('/api/health');
        expect(health.status).toBe(200);
        expect(health.body).toEqual({ status: 'ok' });
      } finally {
        await shutdown();
      }
    });

    it('boots the SQLite app when DATABASE_DRIVER is unset or sqlite', async () => {
      process.env.DATABASE_DRIVER = 'sqlite';
      process.env.DB_PATH = ':memory:';
      process.env.JWT_SECRET = 'test-jwt-secret-key';
      process.env.NODE_ENV = 'test';

      const { app, shutdown } = await createConfiguredApp();
      try {
        const health = await request(app).get('/api/health');
        expect(health.status).toBe(200);
        expect(health.body).toEqual({ status: 'ok' });
      } finally {
        await shutdown();
      }
    });
  });

  describe('INR demo catalogue', () => {
    it('keeps realistic idempotent DEMO-* INR prices', () => {
      expect(DEMO_EVENTS.length).toBeGreaterThanOrEqual(10);
      for (const event of DEMO_EVENTS) {
        expect(event.eventCode.startsWith('DEMO-')).toBe(true);
        expect(event.ticketPrice).toBeGreaterThanOrEqual(299);
        expect(Number.isInteger(event.ticketPrice)).toBe(true);
      }

      const byCode = new Map(DEMO_EVENTS.map((event) => [event.eventCode, event]));
      expect(byCode.get('DEMO-MUS-001')?.ticketPrice).toBe(1499);
      expect(byCode.get('DEMO-BUS-008')?.ticketPrice).toBe(4999);
      expect(byCode.get('DEMO-WEL-011')?.ticketPrice).toBe(299);
    });
  });
});
