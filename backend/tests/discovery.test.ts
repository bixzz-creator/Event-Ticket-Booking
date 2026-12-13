import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Discovery API (/api/discovery and /api/events/browse)', () => {
  const TEST_JWT_SECRET = 'test-jwt-secret-key';
  const originalDbPath = process.env.DB_PATH;
  const originalJwtSecret = process.env.JWT_SECRET;
  const nowIso = '2026-12-13T05:00:00.000Z';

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

  async function registerAndLogin(
    app: ReturnType<typeof createApp>,
    email: string
  ): Promise<{ token: string; userId: number }> {
    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Discovery User',
      email,
      password: 'Password123',
    });
    expect(registerRes.status).toBe(201);
    const loginRes = await request(app).post('/api/auth/login').send({
      email,
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);
    return { token: loginRes.body.token as string, userId: registerRes.body.user.id as number };
  }

  function insertEvent(input: {
    eventCode: string;
    name: string;
    venue: string;
    category: string;
    eventDateTime: string;
    ticketPrice: number;
    availableSeats: number;
    city?: string;
    isFeatured?: boolean;
    description?: string;
  }): number {
    const db = getDatabase();
    const result = db
      .prepare(
        `INSERT INTO events (
           event_code, name, venue, category, event_date_time, ticket_price, available_seats,
           city, description, is_featured
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.eventCode,
        input.name,
        input.venue,
        input.category,
        input.eventDateTime,
        input.ticketPrice,
        input.availableSeats,
        input.city ?? null,
        input.description ?? null,
        input.isFeatured ? 1 : 0
      );
    return Number(result.lastInsertRowid);
  }

  function insertBooking(userId: number, eventId: number, ticketCount: number): void {
    getDatabase()
      .prepare(
        `INSERT INTO bookings (user_id, event_id, ticket_count, total_price, booking_date, status)
         VALUES (?, ?, ?, ?, ?, 'confirmed')`
      )
      .run(userId, eventId, ticketCount, ticketCount * 100, nowIso);
  }

  it('requires authentication for discovery feeds and browse', async () => {
    const app = createApp();
    const feeds = await request(app).get('/api/discovery/feeds');
    expect(feeds.status).toBe(401);

    const browse = await request(app).get('/api/events/browse');
    expect(browse.status).toBe(401);

    const cities = await request(app).get('/api/discovery/cities');
    expect(cities.status).toBe(401);

    const suggestions = await request(app).get('/api/discovery/suggestions?q=rock');
    expect(suggestions.status).toBe(401);
  });

  it('returns featured, trending, popular, upcoming, and recommended feeds from real data', async () => {
    const app = createApp();
    const { token, userId } = await registerAndLogin(app, 'feeds@example.com');

    const featuredId = insertEvent({
      eventCode: 'FEAT-1',
      name: 'Featured Night',
      venue: 'NSCI Dome',
      category: 'Music',
      eventDateTime: '2027-01-20T14:00:00.000Z',
      ticketPrice: 1499,
      availableSeats: 100,
      city: 'Mumbai',
      isFeatured: true,
    });
    const trendingId = insertEvent({
      eventCode: 'TREND-1',
      name: 'Trending Comedy',
      venue: 'Canvas Laugh',
      category: 'Comedy',
      eventDateTime: '2027-02-10T13:30:00.000Z',
      ticketPrice: 799,
      availableSeats: 80,
      city: 'Delhi',
    });
    const quietId = insertEvent({
      eventCode: 'QUIET-1',
      name: 'Quiet Poetry',
      venue: 'Lit Cafe',
      category: 'Arts',
      eventDateTime: '2027-01-05T11:00:00.000Z',
      ticketPrice: 299,
      availableSeats: 40,
      city: 'Bengaluru',
    });
    insertEvent({
      eventCode: 'FREE-1',
      name: 'Free Open Mic',
      venue: 'Community Hall',
      category: 'Comedy',
      eventDateTime: '2027-01-08T12:00:00.000Z',
      ticketPrice: 0,
      availableSeats: 5,
      city: 'Pune',
    });

    insertBooking(userId, trendingId, 5);
    insertBooking(userId, featuredId, 2);
    insertBooking(userId, quietId, 1);

    const res = await request(app)
      .get('/api/discovery/feeds')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.featured.map((e: { id: number }) => e.id)).toContain(featuredId);
    expect(res.body.trending[0].id).toBe(trendingId);
    expect(res.body.popular[0].id).toBe(trendingId);
    expect(res.body.upcoming[0].id).toBe(quietId);
    expect(res.body.recommended.length).toBeGreaterThan(0);
    expect(res.body.free.some((e: { ticketPrice: number }) => e.ticketPrice === 0)).toBe(true);

    const soldOutFlags = [...res.body.featured, ...res.body.upcoming].every(
      (e: { isSoldOut: boolean; isLimitedAvailability: boolean; isFree: boolean }) =>
        typeof e.isSoldOut === 'boolean' &&
        typeof e.isLimitedAvailability === 'boolean' &&
        typeof e.isFree === 'boolean'
    );
    expect(soldOutFlags).toBe(true);
  });

  it('supports advanced browse filters, sorting, and pagination', async () => {
    const app = createApp();
    const { token, userId } = await registerAndLogin(app, 'browse@example.com');

    const mumbaiMusic = insertEvent({
      eventCode: 'BOM-MUSIC',
      name: 'Mumbai Beats',
      venue: 'NCPA',
      category: 'Music',
      eventDateTime: '2027-03-01T14:00:00.000Z',
      ticketPrice: 1200,
      availableSeats: 50,
      city: 'Mumbai',
    });
    insertEvent({
      eventCode: 'DEL-COMEDY',
      name: 'Delhi Laughs',
      venue: 'Epicentre',
      category: 'Comedy',
      eventDateTime: '2027-03-05T14:00:00.000Z',
      ticketPrice: 600,
      availableSeats: 0,
      city: 'Delhi',
    });
    insertEvent({
      eventCode: 'BOM-CHEAP',
      name: 'Mumbai Acoustic',
      venue: 'Blue Frog',
      category: 'Music',
      eventDateTime: '2027-04-01T14:00:00.000Z',
      ticketPrice: 400,
      availableSeats: 8,
      city: 'Mumbai',
    });
    insertBooking(userId, mumbaiMusic, 3);

    const res = await request(app)
      .get('/api/events/browse')
      .query({
        city: 'Mumbai',
        category: 'Music',
        minPrice: 300,
        maxPrice: 1500,
        sort: 'price_asc',
        page: 1,
        pageSize: 10,
      })
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items[0].ticketPrice).toBe(400);
    expect(res.body.items[0].isLimitedAvailability).toBe(true);
    expect(res.body.items[1].ticketPrice).toBe(1200);
    expect(res.body.page).toBe(1);
    expect(res.body.total).toBe(2);
    expect(res.body.hasMore).toBe(false);

    const popularity = await request(app)
      .get('/api/events/browse')
      .query({ sort: 'popularity', page: 1, pageSize: 5 })
      .set('Authorization', `Bearer ${token}`);
    expect(popularity.status).toBe(200);
    expect(popularity.body.items[0].id).toBe(mumbaiMusic);

    const soldOut = await request(app)
      .get('/api/events/browse')
      .query({ city: 'Delhi' })
      .set('Authorization', `Bearer ${token}`);
    expect(soldOut.body.items[0].isSoldOut).toBe(true);
  });

  it('lists distinct cities and search suggestions from event names', async () => {
    const app = createApp();
    const { token } = await registerAndLogin(app, 'suggest@example.com');

    insertEvent({
      eventCode: 'SUG-1',
      name: 'Rock Arena Live',
      venue: 'Stadium',
      category: 'Music',
      eventDateTime: '2027-05-01T14:00:00.000Z',
      ticketPrice: 999,
      availableSeats: 100,
      city: 'Chennai',
    });
    insertEvent({
      eventCode: 'SUG-2',
      name: 'Rock Tribute Night',
      venue: 'Club',
      category: 'Music',
      eventDateTime: '2027-05-02T14:00:00.000Z',
      ticketPrice: 499,
      availableSeats: 40,
      city: 'Hyderabad',
    });

    const cities = await request(app)
      .get('/api/discovery/cities')
      .set('Authorization', `Bearer ${token}`);
    expect(cities.status).toBe(200);
    expect(cities.body.cities).toEqual(expect.arrayContaining(['Chennai', 'Hyderabad']));

    const suggestions = await request(app)
      .get('/api/discovery/suggestions')
      .query({ q: 'rock' })
      .set('Authorization', `Bearer ${token}`);
    expect(suggestions.status).toBe(200);
    expect(suggestions.body.suggestions.length).toBeGreaterThanOrEqual(2);
    expect(
      suggestions.body.suggestions.every((s: string) => s.toLowerCase().includes('rock'))
    ).toBe(true);
  });
});
