import request from 'supertest';
import { createPostgresApp } from '../../src/db/postgres/createPostgresApp';
import { initializePostgresSchema, resetPostgresSchema } from '../../src/db/postgres/schema';
import { createAuthUser, createEventAsAdmin, TEST_JWT_SECRET } from './api/apiFixtures';
import {
  assertTestDatabaseConnectivity,
  closeTestPool,
  getTestPool,
  REQUIRED_TEST_DATABASE_NAME,
  resolveTestDatabaseUrl,
} from './pgTestEnv';

describe('PostgreSQL Phase 2 seating + Phase 3 checkout', () => {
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
    if (originalEnv.DB_PATH === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = originalEnv.DB_PATH;

    if (originalEnv.JWT_SECRET === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalEnv.JWT_SECRET;

    if (originalEnv.DATABASE_DRIVER === undefined) delete process.env.DATABASE_DRIVER;
    else process.env.DATABASE_DRIVER = originalEnv.DATABASE_DRIVER;
  });

  afterAll(async () => {
    await closeTestPool();
  });

  async function setupReservedHold() {
    const pool = getTestPool();
    const app = createPostgresApp(pool);
    const admin = await createAuthUser(app, pool, {
      name: 'Admin',
      email: 'admin-pg-seat@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, pool, {
      name: 'Buyer',
      email: 'buyer-pg-seat@example.com',
    });

    const event = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-PG-SEAT-001',
      name: 'Reserved Checkout Night',
      venue: 'Neon Hall',
      category: 'Music',
      eventDateTime: '2030-08-15T19:00:00.000Z',
      ticketPrice: 1000,
      availableSeats: 4,
    });

    const seatingRes = await request(app)
      .put(`/api/events/${event.id}/seating`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        seatingMode: 'reserved',
        categories: [
          { code: 'GOLD', name: 'Gold', price: 2000, capacity: 2, sortOrder: 1 },
          { code: 'GENERAL', name: 'General', price: 500, capacity: 2, sortOrder: 2 },
        ],
        seats: [
          { categoryCode: 'GOLD', section: 'A', rowLabel: '1', seatNumber: '1' },
          { categoryCode: 'GOLD', section: 'A', rowLabel: '1', seatNumber: '2' },
          { categoryCode: 'GENERAL', section: 'B', rowLabel: '1', seatNumber: '1' },
          { categoryCode: 'GENERAL', section: 'B', rowLabel: '1', seatNumber: '2' },
        ],
      });
    expect(seatingRes.status).toBe(200);
    expect(seatingRes.body.seatingMode).toBe('reserved');
    expect(seatingRes.body.seatCount).toBe(4);

    const seatsRes = await request(app)
      .get(`/api/events/${event.id}/seats`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(seatsRes.status).toBe(200);
    expect(seatsRes.body.seatingMode).toBe('reserved');

    const seatIds = seatsRes.body.seats
      .filter((seat: { categoryCode: string }) => seat.categoryCode === 'GOLD')
      .map((seat: { id: number }) => seat.id);
    expect(seatIds).toHaveLength(2);

    const holdRes = await request(app)
      .post(`/api/events/${event.id}/holds`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ seatIds });
    expect(holdRes.status).toBe(201);
    expect(holdRes.body.hold.status).toBe('active');

    return {
      app,
      pool,
      admin,
      user,
      eventId: event.id,
      holdId: holdRes.body.hold.id as number,
      seatIds,
    };
  }

  it('sets up reserved seating, creates a hold, and blocks GA book on reserved events', async () => {
    const { app, pool, user, eventId } = await setupReservedHold();

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(409);
    expect(bookRes.body.error).toMatch(/reserved seating|checkout|seat selection/i);

    const seats = await pool.query<{ available_seats: number }>(
      `SELECT available_seats FROM events WHERE id = $1`,
      [eventId]
    );
    expect(seats.rows[0].available_seats).toBe(4);
  });

  it('confirms booking on successful demo checkout pay', async () => {
    const { app, pool, user, eventId, holdId } = await setupReservedHold();

    const payRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        method: 'upi',
        demoAccountId: 'upi-success',
        idempotencyKey: 'pg-idem-success-001',
      });
    expect(payRes.status).toBe(201);
    expect(payRes.body.payment.status).toBe('succeeded');
    expect(payRes.body.booking.status).toBe('confirmed');
    expect(payRes.body.booking.ticketCount).toBe(2);
    expect(payRes.body.booking.totalPrice).toBe(4000);
    expect(payRes.body.notice).toMatch(/demo|no real money/i);

    const eventRow = await pool.query<{ available_seats: number }>(
      `SELECT available_seats FROM events WHERE id = $1`,
      [eventId]
    );
    expect(eventRow.rows[0].available_seats).toBe(2);

    const bookedSeats = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM seats WHERE event_id = $1 AND status = 'booked'`,
      [eventId]
    );
    expect(Number(bookedSeats.rows[0].count)).toBe(2);
  });

  it('creates no booking when demo checkout pay fails', async () => {
    const { app, pool, user, eventId, holdId } = await setupReservedHold();

    const failRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        method: 'card',
        demoAccountId: 'card-fail',
        idempotencyKey: 'pg-idem-fail-001',
      });
    expect(failRes.status).toBe(402);
    expect(failRes.body.payment.status).toBe('failed');
    expect(failRes.body.booking).toBeUndefined();

    const bookings = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM bookings WHERE event_id = $1`,
      [eventId]
    );
    expect(Number(bookings.rows[0].count)).toBe(0);

    const held = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM seats WHERE event_id = $1 AND status = 'held'`,
      [eventId]
    );
    expect(Number(held.rows[0].count)).toBe(2);
  });
});
