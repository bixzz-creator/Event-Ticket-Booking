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

describe('GET /api/events/search', () => {
  const TEST_JWT_SECRET = 'test-jwt-secret-key';
  const originalDbPath = process.env.DB_PATH;
  const originalJwtSecret = process.env.JWT_SECRET;

  const sampleEvents: EventPayload[] = [
    {
      eventCode: 'EVT-SEARCH-001',
      name: 'Summer Jazz Night',
      venue: 'Grand Symphony Hall',
      category: 'Music',
      eventDateTime: '2027-06-10T19:00:00.000Z',
      ticketPrice: 50,
      availableSeats: 100,
    },
    {
      eventCode: 'EVT-SEARCH-002',
      name: 'Global Tech Summit',
      venue: 'Metro Convention Center',
      category: 'Technology',
      eventDateTime: '2027-08-15T09:00:00.000Z',
      ticketPrice: 150,
      availableSeats: 300,
    },
    {
      eventCode: 'EVT-SEARCH-003',
      name: 'Indie Rock Showcase',
      venue: 'Grand Outdoor Arena',
      category: 'Music',
      eventDateTime: '2027-09-20T20:00:00.000Z',
      ticketPrice: 80,
      availableSeats: 200,
    },
    {
      eventCode: 'EVT-SEARCH-PAST',
      name: 'Past Jazz Classics',
      venue: 'Grand Symphony Hall',
      category: 'Music',
      eventDateTime: '2020-05-01T19:00:00.000Z',
      ticketPrice: 40,
      availableSeats: 80,
    },
  ];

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
  ): Promise<string> {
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

    return loginRes.body.token as string;
  }

  async function seedEvents(app: ReturnType<typeof createApp>): Promise<string> {
    const adminToken = await createAuthUser(app, {
      name: 'Admin User',
      email: 'admin@example.com',
      isAdmin: true,
    });

    for (const event of sampleEvents) {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(event);
      expect(res.status).toBe(201);
    }

    return createAuthUser(app, {
      name: 'Regular User',
      email: 'user@example.com',
    });
  }

  it('rejects requests without a token', async () => {
    const app = createApp();

    const res = await request(app).get('/api/events/search');

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
  });

  it('returns all upcoming events when no filters are provided and excludes past events', async () => {
    const app = createApp();
    const userToken = await seedEvents(app);

    const res = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(3);
    const codes = res.body.events.map((e: EventPayload) => e.eventCode);
    expect(codes).toEqual(['EVT-SEARCH-001', 'EVT-SEARCH-002', 'EVT-SEARCH-003']);
    expect(codes).not.toContain('EVT-SEARCH-PAST');
  });

  it('searches upcoming events by event name (case insensitive)', async () => {
    const app = createApp();
    const userToken = await seedEvents(app);

    const res = await request(app)
      .get('/api/events/search')
      .query({ name: 'JAZZ' })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].eventCode).toBe('EVT-SEARCH-001');
  });

  it('searches upcoming events by venue (case insensitive)', async () => {
    const app = createApp();
    const userToken = await seedEvents(app);

    const res = await request(app)
      .get('/api/events/search')
      .query({ venue: 'grand' })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(2);
    expect(res.body.events.map((e: EventPayload) => e.eventCode)).toEqual([
      'EVT-SEARCH-001',
      'EVT-SEARCH-003',
    ]);
  });

  it('filters upcoming events by category (case insensitive)', async () => {
    const app = createApp();
    const userToken = await seedEvents(app);

    const res = await request(app)
      .get('/api/events/search')
      .query({ category: 'technology' })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].eventCode).toBe('EVT-SEARCH-002');
  });

  it('filters upcoming events by start date and end date', async () => {
    const app = createApp();
    const userToken = await seedEvents(app);

    const res = await request(app)
      .get('/api/events/search')
      .query({
        startDate: '2027-07-01T00:00:00.000Z',
        endDate: '2027-09-01T00:00:00.000Z',
      })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].eventCode).toBe('EVT-SEARCH-002');
  });

  it('filters upcoming events by minimum and maximum ticket price', async () => {
    const app = createApp();
    const userToken = await seedEvents(app);

    const res = await request(app)
      .get('/api/events/search')
      .query({ minPrice: '60', maxPrice: '100' })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].eventCode).toBe('EVT-SEARCH-003');
  });

  it('supports combining multiple filters together', async () => {
    const app = createApp();
    const userToken = await seedEvents(app);

    const res = await request(app)
      .get('/api/events/search')
      .query({
        category: 'music',
        venue: 'GRAND',
        minPrice: '60',
        maxPrice: '100',
        startDate: '2027-09-01T00:00:00.000Z',
        endDate: '2027-09-30T23:59:59.000Z',
      })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].eventCode).toBe('EVT-SEARCH-003');
  });

  it('returns an empty list when no events match the search', async () => {
    const app = createApp();
    const userToken = await seedEvents(app);

    const res = await request(app)
      .get('/api/events/search')
      .query({ name: 'Nonexistent Orchestra' })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toEqual([]);
  });

  it('excludes past events even when date range includes past dates', async () => {
    const app = createApp();
    const userToken = await seedEvents(app);

    const res = await request(app)
      .get('/api/events/search')
      .query({
        startDate: '2019-01-01T00:00:00.000Z',
        endDate: '2021-01-01T00:00:00.000Z',
      })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toEqual([]);
  });

  describe('invalid date and price range validation', () => {
    it.each([
      ['invalid startDate', { startDate: 'not-a-date' }],
      ['invalid endDate', { endDate: 'invalid-date' }],
      [
        'startDate after endDate',
        { startDate: '2027-10-01T00:00:00.000Z', endDate: '2027-09-01T00:00:00.000Z' },
      ],
      ['non-numeric minPrice', { minPrice: 'cheap' }],
      ['non-numeric maxPrice', { maxPrice: 'expensive' }],
      ['negative minPrice', { minPrice: '-5' }],
      ['negative maxPrice', { maxPrice: '-1' }],
      ['minPrice greater than maxPrice', { minPrice: '100', maxPrice: '50' }],
    ])('rejects search with %s', async (_label, query) => {
      const app = createApp();
      const userToken = await seedEvents(app);

      const res = await request(app)
        .get('/api/events/search')
        .query(query)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });
  });
});
