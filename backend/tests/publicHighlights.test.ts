import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Public discovery highlights (/api/discovery/public-highlights)', () => {
  const originalDbPath = process.env.DB_PATH;
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    closeDatabase();
    process.env.DB_PATH = ':memory:';
    process.env.JWT_SECRET = 'test-jwt-secret-key';
  });

  afterEach(() => {
    closeDatabase();
    if (originalDbPath === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = originalDbPath;
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
  });

  it('is publicly readable without authentication and returns highlight collections', async () => {
    getDatabase()
      .prepare(
        `INSERT INTO events (
           event_code, name, venue, category, event_date_time, ticket_price, available_seats,
           city, is_featured, cover_image_url
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'PUB-1',
        'Public Featured Night',
        'NSCI',
        'Music',
        '2027-06-01T14:00:00.000Z',
        999,
        100,
        'Mumbai',
        1,
        null
      );

    const app = createApp();
    const res = await request(app).get('/api/discovery/public-highlights');

    expect(res.status).toBe(200);
    expect(res.body.featured.length).toBeGreaterThan(0);
    expect(res.body.trending).toBeDefined();
    expect(res.body.upcoming).toBeDefined();
    expect(res.body.categories).toEqual(expect.arrayContaining(['Music']));
    expect(res.body.cities).toEqual(expect.arrayContaining(['Mumbai']));
  });
});
