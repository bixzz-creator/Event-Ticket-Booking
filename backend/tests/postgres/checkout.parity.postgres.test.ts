import request from 'supertest';
import { createPostgresApp } from '../../src/db/postgres/createPostgresApp';
import { resetAndInitializePostgresSchema } from '../../src/db/postgres/schema';
import { createAuthUser, createEventAsAdmin, TEST_JWT_SECRET } from './api/apiFixtures';
import {
  assertTestDatabaseConnectivity,
  closeTestPool,
  getTestPool,
  REQUIRED_TEST_DATABASE_NAME,
  resolveTestDatabaseUrl,
} from './pgTestEnv';

describe('PostgreSQL Phase 2/3 checkout parity (promo, idempotency, free, cancel)', () => {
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
    await resetAndInitializePostgresSchema(pool);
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

  async function setupReservedHoldWithPromo() {
    const pool = getTestPool();
    const app = createPostgresApp(pool);
    const admin = await createAuthUser(app, pool, {
      name: 'Admin',
      email: 'admin-pg-parity@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, pool, {
      name: 'Buyer',
      email: 'buyer-pg-parity@example.com',
    });

    const event = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-PG-PARITY-001',
      name: 'Parity Checkout Night',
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

    await pool.query(
      `INSERT INTO promo_codes (
         code, description, discount_type, discount_value, event_id, max_redemptions, is_active
       ) VALUES ($1, $2, 'percent', 10, $3, 100, TRUE)`,
      ['EVENTHUB10', 'Demo 10% off', event.id]
    );

    const seatsRes = await request(app)
      .get(`/api/events/${event.id}/seats`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(seatsRes.status).toBe(200);

    const seatIds = seatsRes.body.seats
      .filter((seat: { categoryCode: string }) => seat.categoryCode === 'GOLD')
      .map((seat: { id: number }) => seat.id);
    expect(seatIds).toHaveLength(2);

    const holdRes = await request(app)
      .post(`/api/events/${event.id}/holds`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ seatIds });
    expect(holdRes.status).toBe(201);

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

  it('lists demo payment methods and validates promo codes on checkout preview', async () => {
    const { app, user, eventId, holdId } = await setupReservedHoldWithPromo();

    const methodsRes = await request(app)
      .get('/api/checkout/demo-methods')
      .set('Authorization', `Bearer ${user.token}`);
    expect(methodsRes.status).toBe(200);
    expect(methodsRes.body.notice).toMatch(/no real money/i);
    expect(methodsRes.body.methods.map((m: { id: string }) => m.id)).toEqual(
      expect.arrayContaining(['upi', 'card', 'netbanking', 'wallet'])
    );

    const previewRes = await request(app)
      .post('/api/checkout/preview')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ eventId, holdId, promoCode: 'EVENTHUB10' });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.subtotal).toBe(4000);
    expect(previewRes.body.discountAmount).toBe(400);
    expect(previewRes.body.total).toBe(3600);
    expect(previewRes.body.currency).toBe('INR');
    expect(previewRes.body.seats).toHaveLength(2);
  });

  it('confirms booking atomically on successful demo payment and is idempotent', async () => {
    const { app, pool, user, eventId, holdId } = await setupReservedHoldWithPromo();
    const idempotencyKey = 'pg-parity-idem-success-001';

    const payRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        promoCode: 'EVENTHUB10',
        method: 'upi',
        demoAccountId: 'upi-success',
        idempotencyKey,
      });
    expect(payRes.status).toBe(201);
    expect(payRes.body.payment.status).toBe('succeeded');
    expect(payRes.body.payment.transactionRef).toMatch(/^EHDEMO-/);
    expect(payRes.body.booking.status).toBe('confirmed');
    expect(payRes.body.booking.totalPrice).toBe(3600);
    expect(payRes.body.booking.ticketCount).toBe(2);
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

    const promo = await pool.query<{ redemption_count: number }>(
      `SELECT redemption_count FROM promo_codes WHERE UPPER(code::text) = 'EVENTHUB10'`
    );
    expect(promo.rows[0].redemption_count).toBe(1);

    const replay = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        promoCode: 'EVENTHUB10',
        method: 'upi',
        demoAccountId: 'upi-success',
        idempotencyKey,
      });
    expect(replay.status).toBe(200);
    expect(replay.body.booking.id).toBe(payRes.body.booking.id);
    expect(replay.body.payment.transactionRef).toBe(payRes.body.payment.transactionRef);

    const bookingCount = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM bookings WHERE event_id = $1`,
      [eventId]
    );
    expect(Number(bookingCount.rows[0].count)).toBe(1);

    const promoAfterReplay = await pool.query<{ redemption_count: number }>(
      `SELECT redemption_count FROM promo_codes WHERE UPPER(code::text) = 'EVENTHUB10'`
    );
    expect(promoAfterReplay.rows[0].redemption_count).toBe(1);
  });

  it('does not create bookings for failed or cancelled demo payments', async () => {
    const { app, pool, user, eventId, holdId } = await setupReservedHoldWithPromo();

    const failRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        method: 'card',
        demoAccountId: 'card-fail',
        idempotencyKey: 'pg-parity-idem-fail-001',
      });
    expect(failRes.status).toBe(402);
    expect(failRes.body.payment.status).toBe('failed');
    expect(failRes.body.booking).toBeUndefined();

    const cancelPayRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        method: 'wallet',
        demoAccountId: 'wallet-cancel',
        idempotencyKey: 'pg-parity-idem-pay-cancel-001',
      });
    expect(cancelPayRes.status).toBe(409);
    expect(cancelPayRes.body.payment.status).toBe('cancelled');
    expect(cancelPayRes.body.booking).toBeUndefined();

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

  it('rejects invalid promo codes on preview', async () => {
    const { app, user, eventId, holdId } = await setupReservedHoldWithPromo();

    const previewRes = await request(app)
      .post('/api/checkout/preview')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ eventId, holdId, promoCode: 'NOT-A-REAL-CODE' });
    expect(previewRes.status).toBe(400);
    expect(previewRes.body.error).toMatch(/invalid|expired promo/i);
  });

  it('supports free checkout without collecting payment credentials', async () => {
    const pool = getTestPool();
    const app = createPostgresApp(pool);
    const admin = await createAuthUser(app, pool, {
      name: 'Admin',
      email: 'admin-pg-free@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, pool, {
      name: 'User',
      email: 'user-pg-free@example.com',
    });

    const event = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-PG-FREE-001',
      name: 'Community Free Night',
      venue: 'Park',
      category: 'Arts',
      eventDateTime: '2030-09-01T17:00:00.000Z',
      ticketPrice: 0,
      availableSeats: 2,
    });

    await request(app)
      .put(`/api/events/${event.id}/seating`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        seatingMode: 'reserved',
        categories: [{ code: 'GENERAL', name: 'General', price: 0, capacity: 2, sortOrder: 1 }],
        seats: [
          { categoryCode: 'GENERAL', section: 'A', rowLabel: '1', seatNumber: '1' },
          { categoryCode: 'GENERAL', section: 'A', rowLabel: '1', seatNumber: '2' },
        ],
      });

    const seatsRes = await request(app)
      .get(`/api/events/${event.id}/seats`)
      .set('Authorization', `Bearer ${user.token}`);
    const seatIds = seatsRes.body.seats.map((seat: { id: number }) => seat.id);
    const holdRes = await request(app)
      .post(`/api/events/${event.id}/holds`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ seatIds: [seatIds[0]] });
    expect(holdRes.status).toBe(201);

    const payRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId: event.id,
        holdId: holdRes.body.hold.id,
        method: 'free',
        demoAccountId: 'free',
        idempotencyKey: 'pg-parity-idem-free-001',
      });
    expect(payRes.status).toBe(201);
    expect(payRes.body.booking.totalPrice).toBe(0);
    expect(payRes.body.payment.method).toBe('free');
    expect(payRes.body.payment.status).toBe('succeeded');

    const eventRow = await pool.query<{ available_seats: number }>(
      `SELECT available_seats FROM events WHERE id = $1`,
      [event.id]
    );
    expect(eventRow.rows[0].available_seats).toBe(1);
  });

  it('restores reserved seating inventory exactly once on cancellation', async () => {
    const { app, pool, user, eventId, holdId } = await setupReservedHoldWithPromo();

    const payRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        method: 'netbanking',
        demoAccountId: 'netbanking-success',
        idempotencyKey: 'pg-parity-idem-cancel-restore-001',
      });
    expect(payRes.status).toBe(201);
    const bookingId = payRes.body.booking.id as number;

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(cancelRes.status).toBe(200);

    const eventRow = await pool.query<{ available_seats: number }>(
      `SELECT available_seats FROM events WHERE id = $1`,
      [eventId]
    );
    expect(eventRow.rows[0].available_seats).toBe(4);

    const availableSeats = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM seats
       WHERE event_id = $1 AND status IN ('available', 'accessible')`,
      [eventId]
    );
    expect(Number(availableSeats.rows[0].count)).toBe(4);

    const secondCancel = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(secondCancel.status).toBe(409);

    const eventRowAfter = await pool.query<{ available_seats: number }>(
      `SELECT available_seats FROM events WHERE id = $1`,
      [eventId]
    );
    expect(eventRowAfter.rows[0].available_seats).toBe(4);
  });

  it('checks out general admission only after successful demo payment', async () => {
    const pool = getTestPool();
    const app = createPostgresApp(pool);
    const admin = await createAuthUser(app, pool, {
      name: 'Admin',
      email: 'admin-pg-ga@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, pool, {
      name: 'Buyer',
      email: 'buyer-pg-ga@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-PG-GA-001',
      name: 'Postgres General Admission',
      venue: 'Hall',
      category: 'Music',
      eventDateTime: '2030-10-01T19:00:00.000Z',
      ticketPrice: 1000,
      availableSeats: 10,
    });

    await pool.query(
      `INSERT INTO promo_codes (
         code, description, discount_type, discount_value, event_id, max_redemptions, is_active
       ) VALUES ($1, $2, 'percent', 10, $3, 100, true)`,
      ['GA10', 'GA 10% off', event.id]
    );

    const previewRes = await request(app)
      .post('/api/checkout/preview')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ eventId: event.id, quantity: 2, promoCode: 'GA10' });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.admission).toBe('ga');
    expect(previewRes.body.quantity).toBe(2);
    expect(previewRes.body.total).toBe(1800);

    const failRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId: event.id,
        quantity: 2,
        promoCode: 'GA10',
        method: 'upi',
        demoAccountId: 'upi-fail',
        idempotencyKey: 'pg-ga-fail-001',
      });
    expect(failRes.status).toBe(402);
    expect(failRes.body.booking).toBeUndefined();

    const seatsAfterDecline = await pool.query<{ available_seats: number }>(
      `SELECT available_seats FROM events WHERE id = $1`,
      [event.id]
    );
    expect(seatsAfterDecline.rows[0].available_seats).toBe(10);
    const bookingsAfterDecline = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM bookings WHERE event_id = $1`,
      [event.id]
    );
    expect(Number(bookingsAfterDecline.rows[0].count)).toBe(0);

    const payRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId: event.id,
        quantity: 2,
        promoCode: 'GA10',
        method: 'netbanking',
        demoAccountId: 'netbanking-success',
        idempotencyKey: 'pg-ga-success-001',
      });
    expect(payRes.status).toBe(201);
    expect(payRes.body.booking.ticketCount).toBe(2);
    expect(payRes.body.payment.status).toBe('succeeded');

    const seatsAfterPay = await pool.query<{ available_seats: number }>(
      `SELECT available_seats FROM events WHERE id = $1`,
      [event.id]
    );
    expect(seatsAfterPay.rows[0].available_seats).toBe(8);

    const directBook = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 1 });
    expect(directBook.status).toBe(201);

    const seatsAfterDirect = await pool.query<{ available_seats: number }>(
      `SELECT available_seats FROM events WHERE id = $1`,
      [event.id]
    );
    expect(seatsAfterDirect.rows[0].available_seats).toBe(7);

    const listed = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user.token}`);
    expect(listed.status).toBe(200);
    const demoRow = listed.body.bookings.find(
      (row: { id: number }) => row.id === payRes.body.booking.id
    );
    const directRow = listed.body.bookings.find(
      (row: { id: number }) => row.id === directBook.body.booking.id
    );
    expect(demoRow).toMatchObject({ paymentSource: 'demo', refund: null });
    expect(directRow).toMatchObject({ paymentSource: 'direct', refund: null });

    const refundRes = await request(app)
      .post(`/api/bookings/${payRes.body.booking.id}/refund`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ reason: 'Customer request' });
    expect(refundRes.status).toBe(201);

    const afterRefund = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user.token}`);
    const refundedRow = afterRefund.body.bookings.find(
      (row: { id: number }) => row.id === payRes.body.booking.id
    );
    expect(refundedRow.refund).toEqual({ status: 'completed', amount: 1800 });
    expect(
      afterRefund.body.bookings.find((row: { id: number }) => row.id === directBook.body.booking.id)
        .refund
    ).toBeNull();
  });
});
