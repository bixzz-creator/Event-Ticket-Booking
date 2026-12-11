import request from 'supertest';
import { createPostgresApp } from '../../../src/db/postgres/createPostgresApp';
import {
  assertPostgresApiMode,
  getConfiguredDatabaseDriver,
} from '../../../src/db/postgres/runtime';
import { initializePostgresSchema, resetPostgresSchema } from '../../../src/db/postgres/schema';
import {
  bookTickets,
  createAuthUser,
  createEventAsAdmin,
  defaultEvent,
  TEST_JWT_SECRET,
} from './apiFixtures';
import {
  assertTestDatabaseConnectivity,
  closeTestPool,
  getTestPool,
  REQUIRED_TEST_DATABASE_NAME,
  resolveTestDatabaseUrl,
  withTestClient,
} from '../pgTestEnv';

describe('PostgreSQL Express API integration (Supertest + TEST_DATABASE_URL)', () => {
  const originalEnv = {
    DB_PATH: process.env.DB_PATH,
    JWT_SECRET: process.env.JWT_SECRET,
    DATABASE_DRIVER: process.env.DATABASE_DRIVER,
  };

  beforeAll(async () => {
    const testUrl = resolveTestDatabaseUrl();
    expect(testUrl).toContain(`/${REQUIRED_TEST_DATABASE_NAME}`);
    expect(testUrl).not.toEqual(process.env.DATABASE_URL);
    expect(testUrl).not.toEqual(process.env.DATABASE_URL_POOLED);

    const identity = await assertTestDatabaseConnectivity();
    expect(identity.database).toBe(REQUIRED_TEST_DATABASE_NAME);
  });

  beforeEach(async () => {
    delete process.env.DB_PATH;
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.DATABASE_DRIVER = 'postgres';

    const pool = getTestPool();
    await resetPostgresSchema(pool);
    await initializePostgresSchema(pool);
  });

  afterEach(() => {
    if (originalEnv.DB_PATH === undefined) {
      delete process.env.DB_PATH;
    } else {
      process.env.DB_PATH = originalEnv.DB_PATH;
    }

    if (originalEnv.JWT_SECRET === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalEnv.JWT_SECRET;
    }

    if (originalEnv.DATABASE_DRIVER === undefined) {
      delete process.env.DATABASE_DRIVER;
    } else {
      process.env.DATABASE_DRIVER = originalEnv.DATABASE_DRIVER;
    }
  });

  afterAll(async () => {
    await closeTestPool();
  });

  describe('PostgreSQL mode safety (no SQLite fallback)', () => {
    it('selects postgres as the configured API database driver', () => {
      process.env.DATABASE_DRIVER = 'postgres';
      delete process.env.DB_PATH;

      expect(getConfiguredDatabaseDriver()).toBe('postgres');
    });

    it('asserts PostgreSQL API mode and refuses silent SQLite fallback', () => {
      process.env.DATABASE_DRIVER = 'postgres';
      process.env.DB_PATH = ':memory:';

      // DB_PATH may be present, but Postgres mode must still resolve TEST_DATABASE_URL.
      expect(() => assertPostgresApiMode()).not.toThrow();
      expect(() => createPostgresApp(getTestPool())).not.toThrow();
    });

    it('builds a PostgreSQL-backed Express app for isolated eventhub_test', () => {
      const app = createPostgresApp(getTestPool());
      expect(app).toBeTruthy();
    });

    it('fails safely when PostgreSQL configuration is missing', () => {
      const previousDriver = process.env.DATABASE_DRIVER;
      const previousTestUrl = process.env.TEST_DATABASE_URL;
      const previousDatabaseUrl = process.env.DATABASE_URL;

      process.env.DATABASE_DRIVER = 'postgres';
      delete process.env.TEST_DATABASE_URL;
      delete process.env.DATABASE_URL;
      process.env.DB_PATH = ':memory:';

      expect(() => assertPostgresApiMode()).toThrow(/TEST_DATABASE_URL or DATABASE_URL/);

      if (previousDriver === undefined) {
        delete process.env.DATABASE_DRIVER;
      } else {
        process.env.DATABASE_DRIVER = previousDriver;
      }
      if (previousTestUrl === undefined) {
        delete process.env.TEST_DATABASE_URL;
      } else {
        process.env.TEST_DATABASE_URL = previousTestUrl;
      }
      if (previousDatabaseUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previousDatabaseUrl;
      }
    });
  });

  describe('Auth API', () => {
    it('registers and logs in a user with JWT auth', async () => {
      const app = createPostgresApp(getTestPool());

      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Alice Johnson',
        email: 'alice@example.com',
        password: 'Password123',
      });
      expect(registerRes.status).toBe(201);
      expect(registerRes.body.user).toMatchObject({
        name: 'Alice Johnson',
        email: 'alice@example.com',
        role: 'user',
      });
      expect(registerRes.body.user.password_hash).toBeUndefined();

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'Password123',
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.token).toEqual(expect.any(String));
      expect(loginRes.body.user).toMatchObject({
        email: 'alice@example.com',
        role: 'user',
      });
    });

    it('rejects duplicate registration emails case-insensitively', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);

      await createAuthUser(app, pool, { name: 'Alice', email: 'alice@example.com' });

      const duplicate = await request(app).post('/api/auth/register').send({
        name: 'Alice Clone',
        email: 'Alice@example.com',
        password: 'Password123',
      });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error).toBeDefined();
    });

    it('rejects invalid registration and login payloads', async () => {
      const app = createPostgresApp(getTestPool());

      const badRegister = await request(app).post('/api/auth/register').send({
        name: 'A',
        email: 'not-an-email',
        password: 'short',
      });
      expect(badRegister.status).toBe(400);

      const badLogin = await request(app).post('/api/auth/login').send({
        email: 'missing@example.com',
        password: 'Password123',
      });
      expect(badLogin.status).toBe(401);
    });
  });

  describe('Admin authorization and event CRUD', () => {
    it('requires JWT for event routes and admin role for mutations', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);

      const unauth = await request(app).get('/api/events');
      expect(unauth.status).toBe(401);

      const user = await createAuthUser(app, pool, {
        name: 'User',
        email: 'user@example.com',
      });
      const forbidden = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${user.token}`)
        .send(defaultEvent);
      expect(forbidden.status).toBe(403);

      const admin = await createAuthUser(app, pool, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const created = await createEventAsAdmin(app, admin.token, {
        eventCode: 'EVT-ADMIN-1',
        ticketPrice: 1499.5,
      });
      expect(created.id).toBeGreaterThan(0);
      expect(created.ticketPrice).toBeCloseTo(1499.5, 2);

      const listed = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${user.token}`);
      expect(listed.status).toBe(200);
      expect(listed.body.events).toHaveLength(1);

      const updated = await request(app)
        .put(`/api/events/${created.id}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          ...defaultEvent,
          eventCode: 'EVT-ADMIN-1',
          name: 'Updated Finals',
          ticketPrice: 99.99,
          availableSeats: 8,
        });
      expect(updated.status).toBe(200);
      expect(updated.body.event.name).toBe('Updated Finals');
      expect(updated.body.event.ticketPrice).toBeCloseTo(99.99, 2);

      const deleted = await request(app)
        .delete(`/api/events/${created.id}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(deleted.status).toBe(200);
    });

    it('rejects duplicate event codes and invalid event input', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);
      const admin = await createAuthUser(app, pool, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });

      await createEventAsAdmin(app, admin.token, { eventCode: 'EVT-DUP' });

      const duplicate = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ ...defaultEvent, eventCode: 'evt-dup' });
      expect(duplicate.status).toBe(409);

      const invalid = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ ...defaultEvent, eventCode: 'EVT-BAD', ticketPrice: -1, availableSeats: -5 });
      expect(invalid.status).toBe(400);
    });

    it('adds seats through the admin add-seats endpoint', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);
      const admin = await createAuthUser(app, pool, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });

      const res = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ seatsToAdd: 5 });

      expect(res.status).toBe(200);
      expect(res.body.event.availableSeats).toBe(15);
    });
  });

  describe('Event search and filters', () => {
    it('supports name, venue, category, date and price filters', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);
      const admin = await createAuthUser(app, pool, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const user = await createAuthUser(app, pool, {
        name: 'User',
        email: 'user@example.com',
      });

      await createEventAsAdmin(app, admin.token, {
        eventCode: 'EVT-MUSIC',
        name: 'Jazz Night',
        venue: 'Blue Note',
        category: 'Music',
        eventDateTime: '2027-05-01T20:00:00.000Z',
        ticketPrice: 40,
      });
      await createEventAsAdmin(app, admin.token, {
        eventCode: 'EVT-SPORT',
        name: 'Cup Final',
        venue: 'Stadium',
        category: 'Sports',
        eventDateTime: '2027-06-01T18:00:00.000Z',
        ticketPrice: 120,
      });

      const byCategory = await request(app)
        .get('/api/events/search')
        .query({ category: 'Music' })
        .set('Authorization', `Bearer ${user.token}`);
      expect(byCategory.status).toBe(200);
      expect(byCategory.body.events).toHaveLength(1);
      expect(byCategory.body.events[0].eventCode).toBe('EVT-MUSIC');

      const byPrice = await request(app)
        .get('/api/events/search')
        .query({ minPrice: 100, maxPrice: 150 })
        .set('Authorization', `Bearer ${user.token}`);
      expect(byPrice.status).toBe(200);
      expect(byPrice.body.events).toHaveLength(1);
      expect(byPrice.body.events[0].eventCode).toBe('EVT-SPORT');

      const byName = await request(app)
        .get('/api/events/search')
        .query({ name: 'jazz' })
        .set('Authorization', `Bearer ${user.token}`);
      expect(byName.status).toBe(200);
      expect(byName.body.events[0].name).toMatch(/jazz/i);

      const byVenue = await request(app)
        .get('/api/events/search')
        .query({ venue: 'stadium' })
        .set('Authorization', `Bearer ${user.token}`);
      expect(byVenue.status).toBe(200);
      expect(byVenue.body.events[0].venue).toMatch(/stadium/i);

      const byDate = await request(app)
        .get('/api/events/search')
        .query({
          startDate: '2027-05-01T00:00:00.000Z',
          endDate: '2027-05-31T23:59:59.000Z',
        })
        .set('Authorization', `Bearer ${user.token}`);
      expect(byDate.status).toBe(200);
      expect(byDate.body.events).toHaveLength(1);
      expect(byDate.body.events[0].eventCode).toBe('EVT-MUSIC');
    });
  });

  describe('Bookings API', () => {
    it('books tickets with two-decimal total_price precision', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);
      const admin = await createAuthUser(app, pool, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const customer = await createAuthUser(app, pool, {
        name: 'Buyer',
        email: 'buyer@example.com',
      });
      const event = await createEventAsAdmin(app, admin.token, {
        eventCode: 'EVT-PRICE',
        ticketPrice: 333.33,
        availableSeats: 5,
      });

      const res = await bookTickets(app, customer.token, event.id, 3);
      expect(res.status).toBe(201);
      expect(res.body.booking.totalPrice).toBeCloseTo(999.99, 2);
      expect(res.body.booking.ticketCount).toBe(3);
      expect(res.body.booking.status).toBe('confirmed');
    });

    it('lists my bookings and cancels exactly once', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);
      const admin = await createAuthUser(app, pool, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const customer = await createAuthUser(app, pool, {
        name: 'Buyer',
        email: 'buyer@example.com',
      });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });

      const booked = await bookTickets(app, customer.token, event.id, 4);
      expect(booked.status).toBe(201);

      const mine = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${customer.token}`);
      expect(mine.status).toBe(200);
      expect(mine.body.bookings).toHaveLength(1);
      expect(mine.body.bookings[0].id).toBe(booked.body.booking.id);

      const cancelResults = await Promise.all([
        request(app)
          .post(`/api/bookings/${booked.body.booking.id}/cancel`)
          .set('Authorization', `Bearer ${customer.token}`),
        request(app)
          .post(`/api/bookings/${booked.body.booking.id}/cancel`)
          .set('Authorization', `Bearer ${customer.token}`),
        request(app)
          .post(`/api/bookings/${booked.body.booking.id}/cancel`)
          .set('Authorization', `Bearer ${customer.token}`),
      ]);

      expect(cancelResults.filter((result) => result.status === 200)).toHaveLength(1);
      expect(cancelResults.filter((result) => result.status === 409)).toHaveLength(2);

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${customer.token}`);
      expect(eventsRes.body.events[0].availableSeats).toBe(10);
    });

    it('prevents overselling under concurrent booking pressure', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);
      const admin = await createAuthUser(app, pool, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const users = [];
      for (let index = 0; index < 4; index += 1) {
        users.push(
          await createAuthUser(app, pool, {
            name: `Racer ${index + 1}`,
            email: `racer${index + 1}@example.com`,
          })
        );
      }
      const event = await createEventAsAdmin(app, admin.token, {
        eventCode: 'EVT-RACE',
        availableSeats: 5,
      });

      const responses = await Promise.all(
        users.map((user) => bookTickets(app, user.token, event.id, 2))
      );

      expect(responses.filter((result) => result.status === 201)).toHaveLength(2);
      expect(responses.filter((result) => result.status === 409)).toHaveLength(2);

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(eventsRes.body.events[0].availableSeats).toBe(1);
    });

    it('keeps seats unchanged when a booking request must fail (transactional integrity)', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);
      const admin = await createAuthUser(app, pool, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const customer = await createAuthUser(app, pool, {
        name: 'Buyer',
        email: 'buyer@example.com',
      });
      const event = await createEventAsAdmin(app, admin.token, {
        eventCode: 'EVT-ROLLBACK',
        availableSeats: 2,
      });

      const failed = await bookTickets(app, customer.token, event.id, 5);
      expect(failed.status).toBe(409);

      await withTestClient(async (client) => {
        const seats = await client.query<{ available_seats: number }>(
          'SELECT available_seats FROM events WHERE id = $1',
          [event.id]
        );
        expect(seats.rows[0].available_seats).toBe(2);

        const bookings = await client.query<{ count: number }>(
          'SELECT count(*)::int AS count FROM bookings'
        );
        expect(bookings.rows[0].count).toBe(0);
      });
    });

    it('rejects deleting an event that still has bookings', async () => {
      const pool = getTestPool();
      const app = createPostgresApp(pool);
      const admin = await createAuthUser(app, pool, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const customer = await createAuthUser(app, pool, {
        name: 'Buyer',
        email: 'buyer@example.com',
      });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });
      const booked = await bookTickets(app, customer.token, event.id, 2);
      expect(booked.status).toBe(201);

      const deleted = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(deleted.status).toBe(409);

      const mine = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${customer.token}`);
      expect(mine.body.bookings).toHaveLength(1);
    });
  });
});
