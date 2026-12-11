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

describe('Add Seats, Booking Cancellation, and Event Delete Protection', () => {
  const TEST_JWT_SECRET = 'test-jwt-secret-key';
  const originalDbPath = process.env.DB_PATH;
  const originalJwtSecret = process.env.JWT_SECRET;

  const baseEvent: EventInput = {
    eventCode: 'EVT-SEAT-001',
    name: 'Symphony Gala',
    venue: 'Royal Concert Hall',
    category: 'Music',
    eventDateTime: '2027-12-01T19:00:00.000Z',
    ticketPrice: 60,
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

  async function bookTickets(
    app: ReturnType<typeof createApp>,
    token: string,
    eventId: number,
    ticketCount: number
  ): Promise<BookingResponse> {
    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ ticketCount });
    expect(res.status).toBe(201);
    return res.body.booking as BookingResponse;
  }

  describe('POST /api/events/:id/add-seats', () => {
    it('rejects requests without a token', async () => {
      const app = createApp();

      const res = await request(app).post('/api/events/1/add-seats').send({ seats: 10 });

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('allows admin to add seats and increases available seats correctly', async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });

      const res = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ seats: 15 });

      expect(res.status).toBe(200);
      expect(res.body.event.availableSeats).toBe(25);

      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.events[0].availableSeats).toBe(25);
    });

    it('prevents normal users from adding seats', async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const user = await createAuthUser(app, {
        name: 'Alice',
        email: 'alice@example.com',
      });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });

      const res = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${user.token}`)
        .send({ seats: 5 });

      expect(res.status).toBe(403);
      expect(res.body.error).toBeDefined();
    });

    it.each([
      ['zero seats', { seats: 0 }],
      ['negative seats', { seats: -5 }],
      ['decimal seats', { seats: 2.5 }],
      ['missing seats', {}],
      ['string seats', { seats: 'ten' }],
      ['null seats', { seats: null }],
    ])('rejects invalid seat counts (%s)', async (_label, payload) => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });

      const res = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    it('returns 404 when event does not exist', async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const res = await request(app)
        .post('/api/events/99999/add-seats')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ seats: 10 });

      expect(res.status).toBe(404);
      expect(res.body.error).toBeDefined();
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('rejects requests without a token', async () => {
      const app = createApp();

      const res = await request(app).post('/api/bookings/1/cancel');

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('allows users to cancel their own confirmed booking before event starts and restores seats', async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const alice = await createAuthUser(app, { name: 'Alice', email: 'alice@example.com' });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });
      const booking = await bookTickets(app, alice.token, event.id, 4);

      const cancelRes = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${alice.token}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking).toMatchObject({
        id: booking.id,
        userId: alice.user.id,
        eventId: event.id,
        ticketCount: 4,
        status: 'cancelled',
      });

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(eventsRes.body.events[0].availableSeats).toBe(10);

      const myBookingsRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(myBookingsRes.body.bookings[0].status).toBe('cancelled');
    });

    it("prevents users from cancelling another user's booking without changing seats", async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const alice = await createAuthUser(app, { name: 'Alice', email: 'alice@example.com' });
      const bob = await createAuthUser(app, { name: 'Bob', email: 'bob@example.com' });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });
      const booking = await bookTickets(app, alice.token, event.id, 3);

      const res = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${bob.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toBeDefined();

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(eventsRes.body.events[0].availableSeats).toBe(7);

      const myBookingsRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(myBookingsRes.body.bookings[0].status).toBe('confirmed');
    });

    it("prevents admin from cancelling another user's booking without changing seats", async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const alice = await createAuthUser(app, { name: 'Alice', email: 'alice@example.com' });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });
      const booking = await bookTickets(app, alice.token, event.id, 3);

      const res = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${admin.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toBeDefined();

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(eventsRes.body.events[0].availableSeats).toBe(7);
    });

    it('prevents cancelling the same booking twice and does not double-restore seats', async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const alice = await createAuthUser(app, { name: 'Alice', email: 'alice@example.com' });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });
      const booking = await bookTickets(app, alice.token, event.id, 4);

      const firstCancel = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${alice.token}`);
      expect(firstCancel.status).toBe(200);

      const secondCancel = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${alice.token}`);

      expect(secondCancel.status).toBe(409);
      expect(secondCancel.body.error).toBeDefined();

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(eventsRes.body.events[0].availableSeats).toBe(10);
    });

    it('rejects cancellation after the event has started without changing seats', async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const alice = await createAuthUser(app, { name: 'Alice', email: 'alice@example.com' });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });
      const booking = await bookTickets(app, alice.token, event.id, 3);

      getDatabase()
        .prepare('UPDATE events SET event_date_time = ? WHERE id = ?')
        .run('2020-01-01T10:00:00.000Z', event.id);

      const res = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${alice.token}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();

      const row = getDatabase()
        .prepare('SELECT available_seats FROM events WHERE id = ?')
        .get(event.id) as { available_seats: number };
      expect(row.available_seats).toBe(7);

      const myBookingsRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(myBookingsRes.body.bookings[0].status).toBe('confirmed');
    });

    it('returns 404 when booking does not exist', async () => {
      const app = createApp();
      const alice = await createAuthUser(app, { name: 'Alice', email: 'alice@example.com' });

      const res = await request(app)
        .post('/api/bookings/99999/cancel')
        .set('Authorization', `Bearer ${alice.token}`);

      expect(res.status).toBe(404);
      expect(res.body.error).toBeDefined();
    });

    it('does not return seats twice when multiple concurrent cancellation requests arrive', async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const alice = await createAuthUser(app, { name: 'Alice', email: 'alice@example.com' });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });
      const booking = await bookTickets(app, alice.token, event.id, 4);

      const responses = await Promise.all([
        request(app)
          .post(`/api/bookings/${booking.id}/cancel`)
          .set('Authorization', `Bearer ${alice.token}`),
        request(app)
          .post(`/api/bookings/${booking.id}/cancel`)
          .set('Authorization', `Bearer ${alice.token}`),
        request(app)
          .post(`/api/bookings/${booking.id}/cancel`)
          .set('Authorization', `Bearer ${alice.token}`),
      ]);

      const succeeded = responses.filter((r) => r.status === 200);
      const rejected = responses.filter((r) => r.status === 409);

      expect(succeeded).toHaveLength(1);
      expect(rejected).toHaveLength(2);

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(eventsRes.body.events[0].availableSeats).toBe(10);
    });
  });

  describe('DELETE /api/events/:id with existing bookings', () => {
    it('rejects deleting an event that has existing bookings and preserves booking history', async () => {
      const app = createApp();
      const admin = await createAuthUser(app, {
        name: 'Admin',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const alice = await createAuthUser(app, { name: 'Alice', email: 'alice@example.com' });
      const event = await createEventAsAdmin(app, admin.token, { availableSeats: 10 });
      const booking = await bookTickets(app, alice.token, event.id, 2);

      const deleteRes = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${admin.token}`);

      expect(deleteRes.status).toBe(409);
      expect(deleteRes.body.error).toBeDefined();

      const myBookingsRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(myBookingsRes.status).toBe(200);
      expect(myBookingsRes.body.bookings).toHaveLength(1);
      expect(myBookingsRes.body.bookings[0].id).toBe(booking.id);

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(eventsRes.body.events).toHaveLength(1);
      expect(eventsRes.body.events[0].id).toBe(event.id);
    });
  });
});
