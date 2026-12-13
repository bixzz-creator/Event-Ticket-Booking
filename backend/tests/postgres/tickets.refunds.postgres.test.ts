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

describe('PostgreSQL Phase 4 digital tickets and refunds', () => {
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

  it('issues tickets on GA book, verifies QR, and refunds once restoring seats', async () => {
    const pool = getTestPool();
    const app = createPostgresApp(pool);
    const admin = await createAuthUser(app, pool, {
      name: 'Admin',
      email: 'admin-pg-tickets@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, pool, {
      name: 'Buyer',
      email: 'buyer-pg-tickets@example.com',
    });

    const event = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-PG-TKT-001',
      name: 'Postgres Ticket Night',
      venue: 'Neon Hall',
      category: 'Music',
      eventDateTime: '2030-10-01T18:00:00.000Z',
      ticketPrice: 250,
      availableSeats: 10,
    });

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);

    const ticketsRes = await request(app)
      .get('/api/tickets/me')
      .set('Authorization', `Bearer ${user.token}`);
    expect(ticketsRes.status).toBe(200);
    expect(ticketsRes.body.notice).toMatch(/demo/i);
    expect(ticketsRes.body.tickets).toHaveLength(2);
    expect(ticketsRes.body.tickets[0].ticketRef).toMatch(/^EHTKT-/);

    const ticket = ticketsRes.body.tickets[0];
    const verifyRes = await request(app)
      .post('/api/admin/tickets/verify')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ ticketRef: ticket.ticketRef });
    expect(verifyRes.status).toBe(200);

    const checkInRes = await request(app)
      .post('/api/admin/tickets/check-in')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ qrPayload: ticket.qrPayload });
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.ticket.status).toBe('checked_in');

    const refundRes = await request(app)
      .post(`/api/bookings/${bookRes.body.booking.id}/refund`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ reason: 'Changed plans' });
    expect(refundRes.status).toBe(201);
    expect(refundRes.body.booking.status).toBe('cancelled');
    expect(refundRes.body.refund.amount).toBe(500);

    const seats = await pool.query<{ available_seats: number }>(
      `SELECT available_seats FROM events WHERE id = $1`,
      [event.id]
    );
    expect(seats.rows[0].available_seats).toBe(10);

    const duplicate = await request(app)
      .post(`/api/bookings/${bookRes.body.booking.id}/refund`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ reason: 'Again' });
    expect(duplicate.status).toBe(409);
  });
});
