import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

interface EventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
}

interface EventResponse extends EventInput {
  id: number;
}

interface BookingResponse {
  id: number;
  userId: number;
  eventId: number;
  ticketCount: number;
  totalPrice: number;
  bookingDate: string;
  status: string;
}

describe('Ticket Booking API (POST /api/events/:id/book & GET /api/bookings/me)', () => {
  const TEST_JWT_SECRET = 'test-jwt-secret-key';
  const originalDbPath = process.env.DB_PATH;
  const originalJwtSecret = process.env.JWT_SECRET;

  const baseEvent: EventInput = {
    eventCode: 'EVT-BOOK-001',
    name: 'Championship Finals',
    venue: 'National Stadium',
    category: 'Sports',
    eventDateTime: '2027-11-15T18:00:00.000Z',
    ticketPrice: 50,
    availableSeats: 10,
  };

  beforeEach(() => {
    closeDatabase();
    process.env.DB_PATH = ':memory:';
    process.env.JWT_SECRET = TEST_JWT_SECRET;
  });

  afterEach(() => {
    closeDatabase();

    if (originalDbPath === undefined) {
      delete process.env.DB_PATH;
    } else {
      process.env.DB_PATH = originalDbPath;
    }

    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  async function createAuthUser(
    app: ReturnType<typeof createApp>,
    options: { name: string; email: string; isAdmin?: boolean }
  ): Promise<{ token: string; user: { id: number; name: string; email: string; role: string } }> {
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

    const loginRes = await request(app).post('/api/auth/login').send({
      email: options.email,
      password,
    });
    expect(loginRes.status).toBe(200);

    return {
      token: loginRes.body.token as string,
      user: loginRes.body.user as { id: number; name: string; email: string; role: string },
    };
  }

  async function createEventAsAdmin(
    app: ReturnType<typeof createApp>,
    adminToken: string,
    overrides: Partial<EventInput> = {}
  ): Promise<EventResponse> {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...baseEvent, ...overrides });
    expect(res.status).toBe(201);
    return res.body.event as EventResponse;
  }

  describe('authentication checks (requests without token)', () => {
    it('rejects POST /api/events/:id/book without a token', async () => {
      const app = createApp();
      const res = await request(app).post('/api/events/1/book').send({ ticketCount: 2 });

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('rejects GET /api/bookings/me without a token', async () => {
      const app = createApp();
      const res = await request(app).get('/api/bookings/me');

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });
  });

  it('allows a logged-in user to book tickets and stores full booking details', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token);

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ticketCount: 3 });

    expect(res.status).toBe(201);
    const booking = res.body.booking as BookingResponse;
    expect(booking.id).toBeDefined();
    expect(booking.userId).toBe(customer.user.id);
    expect(booking.eventId).toBe(event.id);
    expect(booking.ticketCount).toBe(3);
    expect(booking.totalPrice).toBe(150);
    expect(booking.status).toBe('confirmed');
    expect(Number.isNaN(new Date(booking.bookingDate).getTime())).toBe(false);

    const myBookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(myBookingsRes.status).toBe(200);
    expect(myBookingsRes.body.bookings).toHaveLength(1);
    expect(myBookingsRes.body.bookings[0]).toMatchObject({
      id: booking.id,
      userId: customer.user.id,
      eventId: event.id,
      ticketCount: 3,
      totalPrice: 150,
      status: 'confirmed',
    });
  });

  it('decreases available seats after a successful booking', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ticketCount: 4 });
    expect(bookRes.status).toBe(201);

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.events[0].availableSeats).toBe(6);
  });

  it('allows booking exactly all available seats', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token, { availableSeats: 5 });

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ticketCount: 5 });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.ticketCount).toBe(5);

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.events[0].availableSeats).toBe(0);
  });

  it('rejects booking more than the available seats without changing seats or creating bookings', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token, { availableSeats: 3 });

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ticketCount: 4 });

    expect(bookRes.status).toBe(409);
    expect(bookRes.body.error).toBeDefined();

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(eventsRes.body.events[0].availableSeats).toBe(3);

    const bookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(bookingsRes.status).toBe(200);
    expect(bookingsRes.body.bookings).toEqual([]);
  });

  it.each([
    ['zero tickets', { ticketCount: 0 }],
    ['negative tickets', { ticketCount: -2 }],
    ['decimal tickets', { ticketCount: 1.5 }],
    ['missing ticketCount', {}],
    ['string ticketCount', { ticketCount: 'two' }],
    ['null ticketCount', { ticketCount: null }],
  ])('rejects invalid ticket counts (%s) without modifying seats or bookings', async (_label, payload) => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send(payload);

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(eventsRes.body.events[0].availableSeats).toBe(10);

    const bookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(bookingsRes.status).toBe(200);
    expect(bookingsRes.body.bookings).toEqual([]);
  });

  it('rejects booking for sold-out events', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const soldOutEvent = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-SOLDOUT-BOOK',
      availableSeats: 0,
    });

    const res = await request(app)
      .post(`/api/events/${soldOutEvent.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ticketCount: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error).toBeDefined();
  });

  it('rejects booking for past events', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const pastEvent = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-PAST-BOOK',
      eventDateTime: '2020-01-01T10:00:00.000Z',
      availableSeats: 20,
    });

    const res = await request(app)
      .post(`/api/events/${pastEvent.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ticketCount: 1 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('returns 404 when booking an event that does not exist', async () => {
    const app = createApp();
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });

    const res = await request(app)
      .post('/api/events/99999/book')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ticketCount: 1 });

    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });

  it('preserves booking total price even if the event ticket price is updated later', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token, { ticketPrice: 50 });

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ticketCount: 2 });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.totalPrice).toBe(100);

    const updateRes = await request(app)
      .put(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ ...baseEvent, ticketPrice: 120, availableSeats: 8 });
    expect(updateRes.status).toBe(200);

    const bookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(bookingsRes.status).toBe(200);
    expect(bookingsRes.body.bookings).toHaveLength(1);
    expect(bookingsRes.body.bookings[0].totalPrice).toBe(100);
  });

  it('allows users to see only their own bookings', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const alice = await createAuthUser(app, { name: 'Alice', email: 'alice@example.com' });
    const bob = await createAuthUser(app, { name: 'Bob', email: 'bob@example.com' });

    const event1 = await createEventAsAdmin(app, admin.token, { eventCode: 'EVT-OWN-001' });
    const event2 = await createEventAsAdmin(app, admin.token, { eventCode: 'EVT-OWN-002' });

    const aliceBook = await request(app)
      .post(`/api/events/${event1.id}/book`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ ticketCount: 2 });
    expect(aliceBook.status).toBe(201);

    const bobBook = await request(app)
      .post(`/api/events/${event2.id}/book`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ ticketCount: 1 });
    expect(bobBook.status).toBe(201);

    const aliceBookings = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(aliceBookings.status).toBe(200);
    expect(aliceBookings.body.bookings).toHaveLength(1);
    expect(aliceBookings.body.bookings[0].userId).toBe(alice.user.id);
    expect(aliceBookings.body.bookings[0].eventId).toBe(event1.id);

    const bobBookings = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobBookings.status).toBe(200);
    expect(bobBookings.body.bookings).toHaveLength(1);
    expect(bobBookings.body.bookings[0].userId).toBe(bob.user.id);
    expect(bobBookings.body.bookings[0].eventId).toBe(event2.id);
  });

  it('prevents overbooking when multiple booking requests arrive concurrently', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const users = await Promise.all([
      createAuthUser(app, { name: 'User 1', email: 'u1@example.com' }),
      createAuthUser(app, { name: 'User 2', email: 'u2@example.com' }),
      createAuthUser(app, { name: 'User 3', email: 'u3@example.com' }),
      createAuthUser(app, { name: 'User 4', email: 'u4@example.com' }),
    ]);

    const event = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-RACE-001',
      availableSeats: 5,
    });

    const responses = await Promise.all(
      users.map((u) =>
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${u.token}`)
          .send({ ticketCount: 2 })
      )
    );

    const succeeded = responses.filter((r) => r.status === 201);
    const rejected = responses.filter((r) => r.status === 409);

    expect(succeeded).toHaveLength(2);
    expect(rejected).toHaveLength(2);

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.events[0].availableSeats).toBe(1);
  });

  it('accepts the tickets field in the booking request body', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-TICKETS-FIELD',
      ticketPrice: 40,
      availableSeats: 8,
    });

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      userId: customer.user.id,
      eventId: event.id,
      ticketCount: 2,
      totalPrice: 80,
      status: 'confirmed',
    });
  });

  it('rejects conflicting tickets and ticketCount values without changing seats or bookings', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-CONFLICT-FIELD',
      availableSeats: 6,
    });

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 2, ticketCount: 3 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(eventsRes.body.events[0].availableSeats).toBe(6);

    const bookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(bookingsRes.status).toBe(200);
    expect(bookingsRes.body.bookings).toEqual([]);
  });

  it('includes event details in GET /api/bookings/me responses', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin@example.com',
      isAdmin: true,
    });
    const customer = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice@example.com',
    });
    const event = await createEventAsAdmin(app, admin.token, {
      eventCode: 'EVT-DETAILS-001',
      name: 'Jazz Under the Stars',
      venue: 'Riverside Amphitheater',
      category: 'Music',
      eventDateTime: '2027-10-15T19:30:00.000Z',
      ticketPrice: 45,
      availableSeats: 20,
    });

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);

    const bookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(bookingsRes.status).toBe(200);
    expect(bookingsRes.body.bookings).toHaveLength(1);
    expect(bookingsRes.body.bookings[0]).toMatchObject({
      eventId: event.id,
      eventCode: 'EVT-DETAILS-001',
      eventName: 'Jazz Under the Stars',
      venue: 'Riverside Amphitheater',
      category: 'Music',
      eventDateTime: '2027-10-15T19:30:00.000Z',
      ticketCount: 2,
      totalPrice: 90,
      status: 'confirmed',
      paymentSource: 'direct',
      refund: null,
    });
  });
});
