import request from 'supertest';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db/database';

describe('Backend setup smoke tests', () => {
  it('responds with 200 ok on GET /api/health', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('connects to SQLite and executes a query', () => {
    const db = createDatabase(':memory:');
    try {
      const row = db.prepare('SELECT 1 AS value').get() as { value: number };
      expect(row.value).toBe(1);
    } finally {
      db.close();
    }
  });
});
