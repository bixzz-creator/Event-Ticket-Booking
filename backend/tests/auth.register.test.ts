import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: string;
}

describe('POST /api/auth/register', () => {
  const originalDbPath = process.env.DB_PATH;

  beforeEach(() => {
    closeDatabase();
    process.env.DB_PATH = ':memory:';
  });

  afterEach(() => {
    closeDatabase();
    if (originalDbPath === undefined) {
      delete process.env.DB_PATH;
    } else {
      process.env.DB_PATH = originalDbPath;
    }
  });

  it('registers a user with valid name, email, and password', async () => {
    const app = createApp();

    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      role: 'user',
    });
    expect(res.body.user.id).toBeDefined();
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.password_hash).toBeUndefined();
  });

  describe('missing required fields', () => {
    it.each([
      ['missing name', { email: 'alice@example.com', password: 'Password123' }],
      ['missing email', { name: 'Alice Johnson', password: 'Password123' }],
      ['missing password', { name: 'Alice Johnson', email: 'alice@example.com' }],
      ['empty body', {}],
      ['blank name', { name: '   ', email: 'alice@example.com', password: 'Password123' }],
    ])('rejects registration when %s', async (_label, payload) => {
      const app = createApp();

      const res = await request(app).post('/api/auth/register').send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });
  });

  it.each(['not-an-email', 'alice@', '@example.com', 'alice@example'])(
    'rejects registration with an invalid email: %s',
    async (invalidEmail) => {
      const app = createApp();

      const res = await request(app).post('/api/auth/register').send({
        name: 'Alice Johnson',
        email: invalidEmail,
        password: 'Password123',
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    }
  );

  it('rejects registration when password has fewer than 8 characters', async () => {
    const app = createApp();

    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      password: 'short77',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('rejects registration with a duplicate email', async () => {
    const app = createApp();
    const userPayload = {
      name: 'Alice Johnson',
      email: 'alice@example.com',
      password: 'Password123',
    };

    const firstRes = await request(app).post('/api/auth/register').send(userPayload);
    expect(firstRes.status).toBe(201);

    const duplicateRes = await request(app).post('/api/auth/register').send({
      name: 'Alice Duplicate',
      email: 'ALICE@example.com',
      password: 'AnotherPassword123',
    });

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.error).toBeDefined();
  });

  it('does not store the password as plain text in the database', async () => {
    const app = createApp();
    const plainPassword = 'SuperSecretPassword123';

    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      password: plainPassword,
    });

    expect(res.status).toBe(201);

    const db = getDatabase();
    const row = db
      .prepare('SELECT id, name, email, password_hash, role FROM users WHERE email = ?')
      .get('alice@example.com') as UserRow | undefined;

    expect(row).toBeDefined();
    expect(row?.password_hash).toBeTruthy();
    expect(row?.password_hash).not.toBe(plainPassword);
  });

  it('assigns a normal user role by default', async () => {
    const app = createApp();

    const res = await request(app).post('/api/auth/register').send({
      name: 'Bob Smith',
      email: 'bob@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');

    const db = getDatabase();
    const row = db
      .prepare('SELECT id, name, email, password_hash, role FROM users WHERE email = ?')
      .get('bob@example.com') as UserRow | undefined;

    expect(row?.role).toBe('user');
  });

  it('does not allow users to register themselves as admin', async () => {
    const app = createApp();

    const res = await request(app).post('/api/auth/register').send({
      name: 'Eve Admin',
      email: 'eve@example.com',
      password: 'Password123',
      role: 'admin',
    });

    expect(res.status).toBe(403);
    expect(res.body.error).toBeDefined();

    const db = getDatabase();
    const row = db
      .prepare('SELECT id, name, email, password_hash, role FROM users WHERE email = ?')
      .get('eve@example.com') as UserRow | undefined;

    expect(row).toBeUndefined();
  });
});
