import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Phase 6 in-app notifications and simulated delivery logs', () => {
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
    return {
      token: loginRes.body.token as string,
      user: loginRes.body.user as { id: number; email: string; name: string },
    };
  }

  async function createGaEvent(
    app: ReturnType<typeof createApp>,
    adminToken: string,
    code = 'EVT-NOTIF-001'
  ) {
    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: code,
        name: 'Notification Showcase',
        venue: 'City Hall',
        category: 'Music',
        eventDateTime: '2030-11-01T18:00:00.000Z',
        ticketPrice: 150,
        availableSeats: 20,
      });
    expect(eventRes.status).toBe(201);
    return eventRes.body.event.id as number;
  }

  it('requires authentication for notification endpoints', async () => {
    const app = createApp();
    expect((await request(app).get('/api/notifications')).status).toBe(401);
    expect((await request(app).get('/api/notifications/unread-count')).status).toBe(401);
    expect((await request(app).post('/api/notifications/read-all')).status).toBe(401);
    expect((await request(app).patch('/api/notifications/1/read')).status).toBe(401);
    expect((await request(app).get('/api/notifications/delivery-logs')).status).toBe(401);
  });

  it('creates a booking_confirmed notification and simulated email/SMS logs on GA booking', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-notif@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, {
      name: 'Buyer',
      email: 'buyer-notif@example.com',
    });
    const eventId = await createGaEvent(app, admin.token);

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);

    const listRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${user.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.notifications).toHaveLength(1);
    expect(listRes.body.notifications[0]).toMatchObject({
      type: 'booking_confirmed',
      title: expect.stringMatching(/booking/i),
      isRead: false,
    });
    expect(listRes.body.notifications[0].message).toMatch(/confirmed/i);

    const unreadRes = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${user.token}`);
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.body.unreadCount).toBe(1);

    const logsRes = await request(app)
      .get('/api/notifications/delivery-logs')
      .set('Authorization', `Bearer ${user.token}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.notice).toMatch(/simulat/i);
    const channels = logsRes.body.logs.map((log: { channel: string }) => log.channel).sort();
    expect(channels).toEqual(['email', 'sms']);
    expect(logsRes.body.logs.every((log: { isSimulated: boolean }) => log.isSimulated)).toBe(
      true
    );
    expect(logsRes.body.logs[0].recipient).toMatch(/buyer-notif@example.com|demo/i);
  });

  it('marks a single notification read and mark-all-read clears unread count', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-read@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, {
      name: 'Reader',
      email: 'reader@example.com',
    });
    const eventId = await createGaEvent(app, admin.token, 'EVT-NOTIF-READ');

    await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 1 });

    const listBefore = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${user.token}`);
    const notificationId = listBefore.body.notifications[0].id as number;

    const markOne = await request(app)
      .patch(`/api/notifications/${notificationId}/read`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(markOne.status).toBe(200);
    expect(markOne.body.notification.isRead).toBe(true);

    const unreadAfterOne = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${user.token}`);
    expect(unreadAfterOne.body.unreadCount).toBe(0);

    // Create another booking notification via cancel + rebook path: cancel creates cancel notif
    const bookingId = (
      await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${user.token}`)
    ).body.bookings[0].id as number;

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(cancelRes.status).toBe(200);

    const unreadAfterCancel = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${user.token}`);
    expect(unreadAfterCancel.body.unreadCount).toBeGreaterThanOrEqual(1);

    const markAll = await request(app)
      .post('/api/notifications/read-all')
      .set('Authorization', `Bearer ${user.token}`);
    expect(markAll.status).toBe(200);
    expect(markAll.body.updatedCount).toBeGreaterThanOrEqual(1);

    const unreadFinal = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${user.token}`);
    expect(unreadFinal.body.unreadCount).toBe(0);
  });

  it('creates payment_success notification on demo checkout pay', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-pay-notif@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, {
      name: 'Payer',
      email: 'payer-notif@example.com',
    });

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-PAY-NOTIF',
        name: 'Reserved Night',
        venue: 'Arena',
        category: 'Music',
        eventDateTime: '2030-12-01T19:00:00.000Z',
        ticketPrice: 300,
        availableSeats: 4,
      });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.body.event.id as number;

    const seatingRes = await request(app)
      .put(`/api/events/${eventId}/seating`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        seatingMode: 'reserved',
        categories: [{ code: 'GENERAL', name: 'General', price: 300, capacity: 2, sortOrder: 1 }],
        seats: [
          { categoryCode: 'GENERAL', section: 'A', rowLabel: '1', seatNumber: '1' },
          { categoryCode: 'GENERAL', section: 'A', rowLabel: '1', seatNumber: '2' },
        ],
      });
    expect(seatingRes.status).toBe(200);

    const seatsRes = await request(app)
      .get(`/api/events/${eventId}/seats`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(seatsRes.status).toBe(200);
    const seatId = seatsRes.body.seats[0].id as number;

    const holdRes = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ seatIds: [seatId] });
    expect(holdRes.status).toBe(201);

    const payRes = await request(app)
      .post('/api/checkout/pay')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        holdId: holdRes.body.hold.id,
        method: 'upi',
        demoAccountId: 'upi-success',
        idempotencyKey: 'notif-pay-key-1',
      });
    expect([200, 201]).toContain(payRes.status);
    expect(payRes.body.payment.status).toBe('succeeded');

    const listRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${user.token}`);
    expect(listRes.status).toBe(200);
    const types = listRes.body.notifications.map((n: { type: string }) => n.type);
    expect(types).toContain('payment_success');
  });

  it('creates refund_processed notification when a booking is refunded', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-refund-notif@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, {
      name: 'Refundee',
      email: 'refundee-notif@example.com',
    });
    const eventId = await createGaEvent(app, admin.token, 'EVT-REFUND-NOTIF');

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 1 });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.booking.id as number;

    const refundRes = await request(app)
      .post(`/api/bookings/${bookingId}/refund`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ reason: 'Changed plans' });
    expect(refundRes.status).toBe(201);

    const listRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${user.token}`);
    const types = listRes.body.notifications.map((n: { type: string }) => n.type);
    expect(types).toContain('refund_processed');
    expect(types).toContain('booking_confirmed');
  });

  it('does not expose another user notifications or delivery logs', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-iso@example.com',
      isAdmin: true,
    });
    const alice = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice-iso@example.com',
    });
    const bob = await createAuthUser(app, {
      name: 'Bob',
      email: 'bob-iso@example.com',
    });
    const eventId = await createGaEvent(app, admin.token, 'EVT-ISO-NOTIF');

    await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ tickets: 1 });

    const bobList = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobList.status).toBe(200);
    expect(bobList.body.notifications).toHaveLength(0);

    const bobLogs = await request(app)
      .get('/api/notifications/delivery-logs')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobLogs.body.logs).toHaveLength(0);

    const aliceList = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${alice.token}`);
    const aliceNotificationId = aliceList.body.notifications[0].id as number;

    const bobMark = await request(app)
      .patch(`/api/notifications/${aliceNotificationId}/read`)
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobMark.status).toBe(404);
  });
});
