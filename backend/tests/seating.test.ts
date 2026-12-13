import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Phase 2 seating, categories and temporary holds', () => {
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

    const loginRes = await request(app).post('/api/auth/login').send({
      email: options.email,
      password,
    });
    expect(loginRes.status).toBe(200);
    return { token: loginRes.body.token as string, user: loginRes.body.user };
  }

  async function createReservedEvent(app: ReturnType<typeof createApp>, adminToken: string) {
    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-SEAT-001',
        name: 'Reserved Seating Gala',
        venue: 'Grand Hall',
        category: 'Music',
        eventDateTime: '2030-06-01T18:30:00.000Z',
        ticketPrice: 999,
        availableSeats: 12,
      });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.event.id as number;

    const setupRes = await request(app)
      .put(`/api/events/${eventId}/seating`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        seatingMode: 'reserved',
        categories: [
          { code: 'VIP', name: 'VIP', price: 5000, capacity: 2, sortOrder: 1 },
          { code: 'GOLD', name: 'Gold', price: 3000, capacity: 4, sortOrder: 2 },
          { code: 'SILVER', name: 'Silver', price: 1500, capacity: 4, sortOrder: 3 },
          { code: 'GENERAL', name: 'General', price: 800, capacity: 2, sortOrder: 4 },
        ],
        seats: [
          { categoryCode: 'VIP', section: 'A', rowLabel: '1', seatNumber: '1', status: 'available' },
          { categoryCode: 'VIP', section: 'A', rowLabel: '1', seatNumber: '2', status: 'accessible', isAccessible: true },
          { categoryCode: 'GOLD', section: 'B', rowLabel: '1', seatNumber: '1' },
          { categoryCode: 'GOLD', section: 'B', rowLabel: '1', seatNumber: '2' },
          { categoryCode: 'GOLD', section: 'B', rowLabel: '1', seatNumber: '3' },
          { categoryCode: 'GOLD', section: 'B', rowLabel: '1', seatNumber: '4' },
          { categoryCode: 'SILVER', section: 'C', rowLabel: '1', seatNumber: '1' },
          { categoryCode: 'SILVER', section: 'C', rowLabel: '1', seatNumber: '2' },
          { categoryCode: 'SILVER', section: 'C', rowLabel: '1', seatNumber: '3' },
          { categoryCode: 'SILVER', section: 'C', rowLabel: '1', seatNumber: '4' },
          { categoryCode: 'GENERAL', section: 'D', rowLabel: '1', seatNumber: '1' },
          { categoryCode: 'GENERAL', section: 'D', rowLabel: '1', seatNumber: '2' },
        ],
      });
    expect(setupRes.status).toBe(200);
    return eventId;
  }

  it('exposes ticket categories and interactive seat map for reserved events', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-seat@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, { name: 'User', email: 'user-seat@example.com' });
    const eventId = await createReservedEvent(app, admin.token);

    const categoriesRes = await request(app)
      .get(`/api/events/${eventId}/categories`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(categoriesRes.status).toBe(200);
    expect(categoriesRes.body.categories).toHaveLength(4);
    expect(categoriesRes.body.categories.map((c: { code: string }) => c.code)).toEqual([
      'VIP',
      'GOLD',
      'SILVER',
      'GENERAL',
    ]);

    const layoutRes = await request(app)
      .get(`/api/events/${eventId}/seats`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(layoutRes.status).toBe(200);
    expect(layoutRes.body.seatingMode).toBe('reserved');
    expect(layoutRes.body.seats).toHaveLength(12);
    expect(layoutRes.body.seats.some((s: { status: string }) => s.status === 'accessible')).toBe(
      true
    );
  });

  it('creates a five-minute seat hold and rejects concurrent double booking of the same seats', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-hold@example.com',
      isAdmin: true,
    });
    const alice = await createAuthUser(app, { name: 'Alice', email: 'alice-hold@example.com' });
    const bob = await createAuthUser(app, { name: 'Bob', email: 'bob-hold@example.com' });
    const eventId = await createReservedEvent(app, admin.token);

    const seatsRes = await request(app)
      .get(`/api/events/${eventId}/seats`)
      .set('Authorization', `Bearer ${alice.token}`);
    const goldSeats = seatsRes.body.seats
      .filter((seat: { categoryCode: string; status: string }) => seat.categoryCode === 'GOLD' && seat.status === 'available')
      .slice(0, 2)
      .map((seat: { id: number }) => seat.id);

    const holdRes = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ seatIds: goldSeats });
    expect(holdRes.status).toBe(201);
    expect(holdRes.body.hold.id).toBeGreaterThan(0);
    expect(holdRes.body.hold.status).toBe('active');
    expect(new Date(holdRes.body.hold.expiresAt).getTime()).toBeGreaterThan(Date.now() + 4 * 60 * 1000);
    expect(new Date(holdRes.body.hold.expiresAt).getTime()).toBeLessThanOrEqual(
      Date.now() + 5 * 60 * 1000 + 2000
    );

    const conflictRes = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ seatIds: goldSeats });
    expect(conflictRes.status).toBe(409);

    const layoutAfter = await request(app)
      .get(`/api/events/${eventId}/seats`)
      .set('Authorization', `Bearer ${bob.token}`);
    const held = layoutAfter.body.seats.filter((seat: { id: number }) => goldSeats.includes(seat.id));
    expect(held.every((seat: { status: string }) => seat.status === 'held')).toBe(true);
  });

  it('releases expired holds so seats become available again', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-expire@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, { name: 'User', email: 'user-expire@example.com' });
    const eventId = await createReservedEvent(app, admin.token);

    const seatsRes = await request(app)
      .get(`/api/events/${eventId}/seats`)
      .set('Authorization', `Bearer ${user.token}`);
    const seatId = seatsRes.body.seats.find(
      (seat: { categoryCode: string; status: string }) =>
        seat.categoryCode === 'SILVER' && seat.status === 'available'
    ).id as number;

    const holdRes = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ seatIds: [seatId] });
    expect(holdRes.status).toBe(201);
    const holdId = holdRes.body.hold.id as number;

    getDatabase()
      .prepare(`UPDATE seat_holds SET expires_at = ? WHERE id = ?`)
      .run(new Date(Date.now() - 1000).toISOString(), holdId);

    const releaseRes = await request(app)
      .post(`/api/events/${eventId}/holds/release-expired`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(releaseRes.status).toBe(200);
    expect(releaseRes.body.releasedCount).toBeGreaterThanOrEqual(1);

    const layoutRes = await request(app)
      .get(`/api/events/${eventId}/seats`)
      .set('Authorization', `Bearer ${user.token}`);
    const seat = layoutRes.body.seats.find((entry: { id: number }) => entry.id === seatId);
    expect(seat.status).toBe('available');
  });

  it('blocks legacy GA book API from bypassing inventory on reserved-seating events', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-guard@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, { name: 'User', email: 'user-guard@example.com' });
    const eventId = await createReservedEvent(app, admin.token);

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(409);
    expect(bookRes.body.error).toMatch(/reserved seating|checkout|seat selection/i);

    const eventRow = getDatabase()
      .prepare(`SELECT available_seats FROM events WHERE id = ?`)
      .get(eventId) as { available_seats: number };
    expect(eventRow.available_seats).toBe(12);
  });

  it('preserves general admission booking for GA events', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-ga@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, { name: 'User', email: 'user-ga@example.com' });

    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-GA-001',
        name: 'Open Floor Night',
        venue: 'Club',
        category: 'Music',
        eventDateTime: '2030-07-01T20:00:00.000Z',
        ticketPrice: 400,
        availableSeats: 5,
      });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.event.id as number;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.ticketCount).toBe(2);
    expect(bookRes.body.booking.totalPrice).toBe(800);
  });
});
