import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('User activity APIs (wishlist, recently viewed, search history)', () => {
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
      name: 'Activity User',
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

  function insertEvent(eventCode: string, name = 'Activity Event'): number {
    const result = getDatabase()
      .prepare(
        `INSERT INTO events (
           event_code, name, venue, category, event_date_time, ticket_price, available_seats, city
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        eventCode,
        name,
        'Venue',
        'Music',
        '2027-08-01T14:00:00.000Z',
        500,
        20,
        'Mumbai'
      );
    return Number(result.lastInsertRowid);
  }

  it('requires authentication for wishlist, recently viewed, and search history', async () => {
    const app = createApp();
    expect((await request(app).get('/api/me/wishlist')).status).toBe(401);
    expect((await request(app).post('/api/me/wishlist').send({ eventId: 1 })).status).toBe(401);
    expect((await request(app).get('/api/me/recently-viewed')).status).toBe(401);
    expect((await request(app).post('/api/me/recently-viewed').send({ eventId: 1 })).status).toBe(
      401
    );
    expect((await request(app).get('/api/me/search-history')).status).toBe(401);
    expect((await request(app).delete('/api/me/search-history')).status).toBe(401);
  });

  it('manages wishlist favorites for the authenticated owner only', async () => {
    const app = createApp();
    const owner = await registerAndLogin(app, 'owner@example.com');
    const other = await registerAndLogin(app, 'other@example.com');
    const eventId = insertEvent('WISH-1', 'Wishlist Concert');

    const add = await request(app)
      .post('/api/me/wishlist')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ eventId });
    expect(add.status).toBe(201);
    expect(add.body.eventId).toBe(eventId);

    const listOwner = await request(app)
      .get('/api/me/wishlist')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(listOwner.status).toBe(200);
    expect(listOwner.body.items.map((item: { id: number }) => item.id)).toContain(eventId);

    const listOther = await request(app)
      .get('/api/me/wishlist')
      .set('Authorization', `Bearer ${other.token}`);
    expect(listOther.status).toBe(200);
    expect(listOther.body.items).toHaveLength(0);

    const remove = await request(app)
      .delete(`/api/me/wishlist/${eventId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(remove.status).toBe(200);

    const afterRemove = await request(app)
      .get('/api/me/wishlist')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(afterRemove.body.items).toHaveLength(0);
  });

  it('tracks recently viewed events per user without leaking across accounts', async () => {
    const app = createApp();
    const userA = await registerAndLogin(app, 'view-a@example.com');
    const userB = await registerAndLogin(app, 'view-b@example.com');
    const first = insertEvent('VIEW-1', 'First View');
    const second = insertEvent('VIEW-2', 'Second View');

    await request(app)
      .post('/api/me/recently-viewed')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ eventId: first });
    await request(app)
      .post('/api/me/recently-viewed')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ eventId: second });

    const listA = await request(app)
      .get('/api/me/recently-viewed')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(listA.status).toBe(200);
    expect(listA.body.items.map((item: { id: number }) => item.id)).toEqual([second, first]);

    const listB = await request(app)
      .get('/api/me/recently-viewed')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(listB.status).toBe(200);
    expect(listB.body.items).toHaveLength(0);
  });

  it('stores and clears search history for the authenticated owner only', async () => {
    const app = createApp();
    const owner = await registerAndLogin(app, 'history-owner@example.com');
    const other = await registerAndLogin(app, 'history-other@example.com');

    const add = await request(app)
      .post('/api/me/search-history')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ query: 'mumbai music' });
    expect(add.status).toBe(201);

    await request(app)
      .post('/api/me/search-history')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ query: 'delhi comedy' });

    const listOwner = await request(app)
      .get('/api/me/search-history')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(listOwner.status).toBe(200);
    expect(listOwner.body.items.map((item: { query: string }) => item.query)).toEqual([
      'delhi comedy',
      'mumbai music',
    ]);

    const listOther = await request(app)
      .get('/api/me/search-history')
      .set('Authorization', `Bearer ${other.token}`);
    expect(listOther.body.items).toHaveLength(0);

    const clear = await request(app)
      .delete('/api/me/search-history')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(clear.status).toBe(200);

    const afterClear = await request(app)
      .get('/api/me/search-history')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(afterClear.body.items).toHaveLength(0);
  });
});
