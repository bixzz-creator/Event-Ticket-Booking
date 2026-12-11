import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

interface EventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
}

describe('Event Management API (/api/events)', () => {
  const TEST_JWT_SECRET = 'test-jwt-secret-key';
  const originalDbPath = process.env.DB_PATH;
  const originalJwtSecret = process.env.JWT_SECRET;

  const validEvent: EventPayload = {
    eventCode: 'EVT-2027-001',
    name: 'Summer Rock Festival',
    venue: 'Central Arena',
    category: 'Music',
    eventDateTime: '2027-07-20T18:30:00.000Z',
    ticketPrice: 75.5,
    availableSeats: 200,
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
    options: { name: string; email: string; password?: string; isAdmin?: boolean }
  ): Promise<string> {
    const password = options.password ?? 'Password123';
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

    return loginRes.body.token as string;
  }

  describe('authentication checks (requests without token)', () => {
    it('rejects GET /api/events without a token', async () => {
      const app = createApp();
      const res = await request(app).get('/api/events');

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('rejects POST /api/events without a token', async () => {
      const app = createApp();
      const res = await request(app).post('/api/events').send(validEvent);

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('rejects PUT /api/events/:id without a token', async () => {
      const app = createApp();
      const res = await request(app).put('/api/events/1').send(validEvent);

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('rejects DELETE /api/events/:id without a token', async () => {
      const app = createApp();
      const res = await request(app).delete('/api/events/1');

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });
  });

  describe('admin CRUD operations', () => {
    it('allows admin to create an event', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validEvent);

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject(validEvent);
      expect(res.body.event.id).toBeDefined();
    });

    it('allows admin to update an existing event', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const createRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validEvent);
      expect(createRes.status).toBe(201);
      const eventId = createRes.body.event.id;

      const updatedPayload: EventPayload = {
        ...validEvent,
        name: 'Summer Rock Festival - Extended',
        venue: 'Grand Stadium',
        ticketPrice: 90,
        availableSeats: 350,
      };

      const updateRes = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(updatedPayload);

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.event).toMatchObject({
        id: eventId,
        ...updatedPayload,
      });
    });

    it('allows admin to delete an existing event', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const createRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validEvent);
      expect(createRes.status).toBe(201);
      const eventId = createRes.body.event.id;

      const deleteRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(deleteRes.status).toBe(200);

      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.events).toHaveLength(0);
    });
  });

  describe('normal user authorization restrictions', () => {
    it('prevents normal users from creating events', async () => {
      const app = createApp();
      const userToken = await createAuthUser(app, {
        name: 'Regular User',
        email: 'user@example.com',
      });

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validEvent);

      expect(res.status).toBe(403);
      expect(res.body.error).toBeDefined();
    });

    it('prevents normal users from updating events', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const userToken = await createAuthUser(app, {
        name: 'Regular User',
        email: 'user@example.com',
      });

      const createRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validEvent);
      expect(createRes.status).toBe(201);

      const res = await request(app)
        .put(`/api/events/${createRes.body.event.id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ ...validEvent, name: 'Unauthorized Update' });

      expect(res.status).toBe(403);
      expect(res.body.error).toBeDefined();
    });

    it('prevents normal users from deleting events', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const userToken = await createAuthUser(app, {
        name: 'Regular User',
        email: 'user@example.com',
      });

      const createRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validEvent);
      expect(createRes.status).toBe(201);

      const res = await request(app)
        .delete(`/api/events/${createRes.body.event.id}`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toBeDefined();
    });
  });

  describe('duplicate event codes', () => {
    it('rejects duplicate event codes during creation', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const firstRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validEvent);
      expect(firstRes.status).toBe(201);

      const duplicateRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ...validEvent,
          eventCode: validEvent.eventCode.toLowerCase(),
          name: 'Another Event',
        });

      expect(duplicateRes.status).toBe(409);
      expect(duplicateRes.body.error).toBeDefined();
    });

    it('rejects duplicate event codes during update', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const firstRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validEvent);
      expect(firstRes.status).toBe(201);

      const secondRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ...validEvent,
          eventCode: 'EVT-2027-002',
          name: 'Tech Summit',
        });
      expect(secondRes.status).toBe(201);

      const updateRes = await request(app)
        .put(`/api/events/${secondRes.body.event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ...validEvent,
          eventCode: validEvent.eventCode,
          name: 'Tech Summit Updated',
        });

      expect(updateRes.status).toBe(409);
      expect(updateRes.body.error).toBeDefined();
    });
  });

  describe('validation checks', () => {
    it.each([
      ['missing eventCode', { ...validEvent, eventCode: '' }],
      ['missing name', { ...validEvent, name: '   ' }],
      ['missing venue', { ...validEvent, venue: '' }],
      ['missing category', { ...validEvent, category: '' }],
      ['missing eventDateTime', { ...validEvent, eventDateTime: '' }],
      ['invalid eventDateTime', { ...validEvent, eventDateTime: 'not-a-valid-date' }],
      ['empty body', {}],
    ])('rejects creation with invalid details (%s)', async (_label, payload) => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    it.each([
      ['negative price', { ...validEvent, ticketPrice: -10 }],
      ['non-numeric price', { ...validEvent, ticketPrice: 'fifty' }],
      ['negative seats', { ...validEvent, availableSeats: -5 }],
      ['non-integer seats', { ...validEvent, availableSeats: 12.5 }],
      ['non-numeric seats', { ...validEvent, availableSeats: 'hundred' }],
    ])('rejects creation with %s', async (_label, payload) => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    it('allows zero available seats for sold-out events', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const soldOutEvent: EventPayload = {
        ...validEvent,
        eventCode: 'EVT-SOLDOUT-001',
        availableSeats: 0,
      };

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(soldOutEvent);

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject(soldOutEvent);
      expect(res.body.event.availableSeats).toBe(0);
    });
  });

  describe('viewing upcoming events', () => {
    it('allows logged-in users to view upcoming events and excludes past events', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });
      const userToken = await createAuthUser(app, {
        name: 'Regular User',
        email: 'user@example.com',
      });

      const pastEvent: EventPayload = {
        eventCode: 'EVT-PAST-001',
        name: 'Past Concert',
        venue: 'Old Hall',
        category: 'Music',
        eventDateTime: '2020-05-01T19:00:00.000Z',
        ticketPrice: 40,
        availableSeats: 50,
      };

      const upcomingEvent: EventPayload = {
        eventCode: 'EVT-FUTURE-001',
        name: 'Upcoming Gala',
        venue: 'City Theater',
        category: 'Arts',
        eventDateTime: '2028-09-10T20:00:00.000Z',
        ticketPrice: 120,
        availableSeats: 150,
      };

      const pastRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(pastEvent);
      expect(pastRes.status).toBe(201);

      const futureRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(upcomingEvent);
      expect(futureRes.status).toBe(201);

      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.events).toHaveLength(1);
      expect(listRes.body.events[0]).toMatchObject(upcomingEvent);
      expect(listRes.body.events[0].id).toBeDefined();
    });
  });

  describe('non-existent event handling', () => {
    it('returns 404 when updating an event that does not exist', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const res = await request(app)
        .put('/api/events/99999')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validEvent);

      expect(res.status).toBe(404);
      expect(res.body.error).toBeDefined();
    });

    it('returns 404 when deleting an event that does not exist', async () => {
      const app = createApp();
      const adminToken = await createAuthUser(app, {
        name: 'Admin User',
        email: 'admin@example.com',
        isAdmin: true,
      });

      const res = await request(app)
        .delete('/api/events/99999')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(404);
      expect(res.body.error).toBeDefined();
    });
  });
});
