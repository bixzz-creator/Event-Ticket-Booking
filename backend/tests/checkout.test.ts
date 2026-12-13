import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Phase 3 demo checkout and payments', () => {
  const TEST_JWT_SECRET = 'test-jwt-secret-key';
  const originalDbPath = process.env.DB_PATH;
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    closeDatabase();
    process.env.DB_PATH = ':memory:';
    process.env.JWT_SECRET = TEST_JWT_SECRET;
  });

  afterEach(() => {
    closeDatabase();
    if (originalDbPath === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = originalDbPath;
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
  });

  async function createAuthUser(
    app: ReturnType<typeof createApp>,
    options: { name: string; email: string; isAdmin?: boolean }
  ) {
    const password = 'Password123';
    const registerRes = await request(app).post('/api/auth/register').send({
      name: options.name,
      email: options.email,
      password,
    });
    expect(registerRes.status).toBe(201);
    if (options.isAdmin) {
      getDatabase()
        .prepare(`UPDATE users SET role = 'admin' WHERE id = ?`)
        .run(registerRes.body.user.id);
    }
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: options.email, password });
    expect(loginRes.status).toBe(200);
    return { token: loginRes.body.token as string, user: loginRes.body.user };
  }

  async function setupHold(app: ReturnType<typeof createApp>) {
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-checkout@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, {
      name: 'Buyer',
      email: 'buyer-checkout@example.com',
    });

    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-CHK-001',
        name: 'Checkout Showcase',
        venue: 'Metro Arena',
        category: 'Music',
        eventDateTime: '2030-08-15T19:00:00.000Z',
        ticketPrice: 1000,
        availableSeats: 4,
      });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.event.id as number;

    const seatingRes = await request(app)
      .put(`/api/events/${eventId}/seating`)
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

    getDatabase()
      .prepare(
        `INSERT INTO promo_codes (
           code, description, discount_type, discount_value, event_id, max_redemptions, is_active
         ) VALUES (?, ?, 'percent', 10, ?, 100, 1)`
      )
      .run('EVENTHUB10', 'Demo 10% off', eventId);

    const seatsRes = await request(app)
      .get(`/api/events/${eventId}/seats`)
      .set('Authorization', `Bearer ${user.token}`);
    const seatIds = seatsRes.body.seats
      .filter((seat: { categoryCode: string }) => seat.categoryCode === 'GOLD')
      .map((seat: { id: number }) => seat.id);

    const holdRes = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ seatIds });
    expect(holdRes.status).toBe(201);

    return { admin, user, eventId, holdId: holdRes.body.hold.id as number, seatIds };
  }

  it('lists demo payment methods and validates promo codes on checkout preview', async () => {
    const app = createApp();
    const { user, eventId, holdId } = await setupHold(app);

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
    const app = createApp();
    const { user, eventId, holdId } = await setupHold(app);
    const idempotencyKey = 'idem-success-001';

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

    const eventRow = getDatabase()
      .prepare(`SELECT available_seats FROM events WHERE id = ?`)
      .get(eventId) as { available_seats: number };
    expect(eventRow.available_seats).toBe(2);

    const bookedSeats = getDatabase()
      .prepare(`SELECT COUNT(*) AS count FROM seats WHERE event_id = ? AND status = 'booked'`)
      .get(eventId) as { count: number };
    expect(bookedSeats.count).toBe(2);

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

    const bookingCount = getDatabase()
      .prepare(`SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?`)
      .get(eventId) as { count: number };
    expect(bookingCount.count).toBe(1);
  });

  it('does not create bookings for failed or cancelled demo payments', async () => {
    const app = createApp();
    const { user, eventId, holdId } = await setupHold(app);

    const failRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        method: 'card',
        demoAccountId: 'card-fail',
        idempotencyKey: 'idem-fail-001',
      });
    expect(failRes.status).toBe(402);
    expect(failRes.body.payment.status).toBe('failed');
    expect(failRes.body.booking).toBeUndefined();

    const cancelRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        method: 'wallet',
        demoAccountId: 'wallet-cancel',
        idempotencyKey: 'idem-cancel-001',
      });
    expect(cancelRes.status).toBe(409);
    expect(cancelRes.body.payment.status).toBe('cancelled');
    expect(cancelRes.body.booking).toBeUndefined();

    const bookings = getDatabase()
      .prepare(`SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?`)
      .get(eventId) as { count: number };
    expect(bookings.count).toBe(0);

    const held = getDatabase()
      .prepare(`SELECT COUNT(*) AS count FROM seats WHERE event_id = ? AND status = 'held'`)
      .get(eventId) as { count: number };
    expect(held.count).toBe(2);
  });

  it('supports free checkout without collecting payment credentials', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-free@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, { name: 'User', email: 'user-free@example.com' });

    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-FREE-001',
        name: 'Community Free Night',
        venue: 'Park',
        category: 'Arts',
        eventDateTime: '2030-09-01T17:00:00.000Z',
        ticketPrice: 0,
        availableSeats: 2,
      });
    const eventId = createRes.body.event.id as number;

    await request(app)
      .put(`/api/events/${eventId}/seating`)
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
      .get(`/api/events/${eventId}/seats`)
      .set('Authorization', `Bearer ${user.token}`);
    const seatIds = seatsRes.body.seats.map((seat: { id: number }) => seat.id);
    const holdRes = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ seatIds: [seatIds[0]] });

    const payRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId: holdRes.body.hold.id,
        method: 'free',
        demoAccountId: 'free',
        idempotencyKey: 'idem-free-001',
      });
    expect(payRes.status).toBe(201);
    expect(payRes.body.booking.totalPrice).toBe(0);
    expect(payRes.body.payment.method).toBe('free');
    expect(payRes.body.payment.status).toBe('succeeded');
  });

  it('restores reserved seating inventory exactly once on cancellation', async () => {
    const app = createApp();
    const { user, eventId, holdId } = await setupHold(app);

    const payRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId,
        method: 'netbanking',
        demoAccountId: 'netbanking-success',
        idempotencyKey: 'idem-cancel-restore-001',
      });
    expect(payRes.status).toBe(201);
    const bookingId = payRes.body.booking.id as number;

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(cancelRes.status).toBe(200);

    const eventRow = getDatabase()
      .prepare(`SELECT available_seats FROM events WHERE id = ?`)
      .get(eventId) as { available_seats: number };
    expect(eventRow.available_seats).toBe(4);

    const availableSeats = getDatabase()
      .prepare(`SELECT COUNT(*) AS count FROM seats WHERE event_id = ? AND status IN ('available', 'accessible')`)
      .get(eventId) as { count: number };
    expect(availableSeats.count).toBe(4);

    const secondCancel = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(secondCancel.status).toBe(409);

    const eventRowAfter = getDatabase()
      .prepare(`SELECT available_seats FROM events WHERE id = ?`)
      .get(eventId) as { available_seats: number };
    expect(eventRowAfter.available_seats).toBe(4);
  });

  it('checks out general admission only after successful demo payment', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-ga-checkout@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, {
      name: 'Buyer',
      email: 'buyer-ga-checkout@example.com',
    });

    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-GA-CHK-001',
        name: 'General Admission Night',
        venue: 'City Hall',
        category: 'Music',
        eventDateTime: '2030-10-01T19:00:00.000Z',
        ticketPrice: 1000,
        availableSeats: 10,
      });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.event.id as number;

    getDatabase()
      .prepare(
        `INSERT INTO promo_codes (
           code, description, discount_type, discount_value, event_id, max_redemptions, is_active
         ) VALUES (?, ?, 'percent', 10, ?, 100, 1)`
      )
      .run('GA10', 'GA 10% off', eventId);

    const previewRes = await request(app)
      .post('/api/checkout/preview')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ eventId, quantity: 2, promoCode: 'GA10' });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.admission).toBe('ga');
    expect(previewRes.body.quantity).toBe(2);
    expect(previewRes.body.holdId).toBeNull();
    expect(previewRes.body.subtotal).toBe(2000);
    expect(previewRes.body.discountAmount).toBe(200);
    expect(previewRes.body.total).toBe(1800);

    const failRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        quantity: 2,
        promoCode: 'GA10',
        method: 'upi',
        demoAccountId: 'upi-fail',
        idempotencyKey: 'ga-fail-001',
      });
    expect(failRes.status).toBe(402);
    expect(failRes.body.booking).toBeUndefined();

    const cancelRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        quantity: 2,
        method: 'wallet',
        demoAccountId: 'wallet-cancel',
        idempotencyKey: 'ga-cancel-001',
      });
    expect(cancelRes.status).toBe(409);
    expect(cancelRes.body.payment.status).toBe('cancelled');

    const seatsAfterDecline = getDatabase()
      .prepare(`SELECT available_seats FROM events WHERE id = ?`)
      .get(eventId) as { available_seats: number };
    expect(seatsAfterDecline.available_seats).toBe(10);
    const bookingsAfterDecline = getDatabase()
      .prepare(`SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?`)
      .get(eventId) as { count: number };
    expect(bookingsAfterDecline.count).toBe(0);

    const payRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        quantity: 2,
        promoCode: 'GA10',
        method: 'card',
        demoAccountId: 'card-success',
        idempotencyKey: 'ga-success-001',
      });
    expect(payRes.status).toBe(201);
    expect(payRes.body.booking.ticketCount).toBe(2);
    expect(payRes.body.booking.totalPrice).toBe(1800);
    expect(payRes.body.payment.status).toBe('succeeded');
    expect(String(payRes.body.payment.transactionRef)).toMatch(/^EHDEMO-/);

    const replay = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        quantity: 2,
        promoCode: 'GA10',
        method: 'card',
        demoAccountId: 'card-success',
        idempotencyKey: 'ga-success-001',
      });
    expect(replay.status).toBe(200);
    expect(replay.body.booking.id).toBe(payRes.body.booking.id);

    const seatsAfterPay = getDatabase()
      .prepare(`SELECT available_seats FROM events WHERE id = ?`)
      .get(eventId) as { available_seats: number };
    expect(seatsAfterPay.available_seats).toBe(8);

    const directBook = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 1 });
    expect(directBook.status).toBe(201);
    expect(directBook.body.booking.ticketCount).toBe(1);

    const seatsAfterDirect = getDatabase()
      .prepare(`SELECT available_seats FROM events WHERE id = ?`)
      .get(eventId) as { available_seats: number };
    expect(seatsAfterDirect.available_seats).toBe(7);

    const freeRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-GA-FREE-001',
        name: 'Open Lawn Session',
        venue: 'Park',
        category: 'Arts',
        eventDateTime: '2030-11-01T17:00:00.000Z',
        ticketPrice: 0,
        availableSeats: 2,
      });
    const freeEventId = freeRes.body.event.id as number;
    const freePay = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId: freeEventId,
        quantity: 1,
        method: 'free',
        demoAccountId: 'free',
        idempotencyKey: 'ga-free-001',
      });
    expect(freePay.status).toBe(201);
    expect(freePay.body.booking.totalPrice).toBe(0);
    expect(freePay.body.payment.method).toBe('free');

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
    const untouchedRow = afterRefund.body.bookings.find(
      (row: { id: number }) => row.id === directBook.body.booking.id
    );
    expect(refundedRow.refund).toEqual({ status: 'completed', amount: 1800 });
    expect(untouchedRow.refund).toBeNull();

    const reserved = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-GA-RSV-001',
        name: 'Reserved Only',
        venue: 'Hall',
        category: 'Music',
        eventDateTime: '2030-12-01T19:00:00.000Z',
        ticketPrice: 500,
        availableSeats: 2,
      });
    const reservedId = reserved.body.event.id as number;
    await request(app)
      .put(`/api/events/${reservedId}/seating`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        seatingMode: 'reserved',
        categories: [{ code: 'STD', name: 'Standard', price: 500, capacity: 2, sortOrder: 1 }],
        seats: [
          { categoryCode: 'STD', section: 'A', rowLabel: '1', seatNumber: '1' },
          { categoryCode: 'STD', section: 'A', rowLabel: '1', seatNumber: '2' },
        ],
      });
    const reservedPreview = await request(app)
      .post('/api/checkout/preview')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ eventId: reservedId, quantity: 1 });
    expect(reservedPreview.status).toBe(409);
    expect(reservedPreview.body.error).toMatch(/seat selection/i);
  });
});
