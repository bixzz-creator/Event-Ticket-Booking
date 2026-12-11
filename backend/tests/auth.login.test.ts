import crypto from 'crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase } from '../src/db/database';

interface JwtHeader {
  alg: string;
  typ: string;
}

interface JwtPayload {
  userId: number;
  role: string;
  iat?: number;
  exp?: number;
}

function verifyHs256Jwt(token: string, secret: string): { header: JwtHeader; payload: JwtPayload } {
  const parts = token.split('.');
  expect(parts).toHaveLength(3);

  const [headerB64, payloadB64, signatureB64] = parts;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  expect(signatureB64).toBe(expectedSignature);

  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as JwtHeader;
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as JwtPayload;

  return { header, payload };
}

describe('POST /api/auth/login', () => {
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

  async function registerTestUser(app: ReturnType<typeof createApp>) {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      password: 'Password123',
    });
    expect(res.status).toBe(201);
    return res.body.user as { id: number; name: string; email: string; role: string };
  }

  it('logs in with correct email and password', async () => {
    const app = createApp();
    const registeredUser = await registerTestUser(app);

    const res = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      id: registeredUser.id,
      name: 'Alice Johnson',
      email: 'alice@example.com',
      role: 'user',
    });
  });

  it('rejects login with wrong password', async () => {
    const app = createApp();
    await registerTestUser(app);

    const res = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'WrongPassword123',
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
    expect(res.body.token).toBeUndefined();
  });

  it('rejects login with an email that does not exist', async () => {
    const app = createApp();

    const res = await request(app).post('/api/auth/login').send({
      email: 'doesnotexist@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
    expect(res.body.token).toBeUndefined();
  });

  describe('missing email or password', () => {
    it.each([
      ['missing email', { password: 'Password123' }],
      ['missing password', { email: 'alice@example.com' }],
      ['empty body', {}],
      ['blank email', { email: '   ', password: 'Password123' }],
      ['empty password', { email: 'alice@example.com', password: '' }],
    ])('rejects login when %s', async (_label, payload) => {
      const app = createApp();

      const res = await request(app).post('/api/auth/login').send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });
  });

  it('returns a valid JWT token on successful login', async () => {
    const app = createApp();
    await registerTestUser(app);

    const res = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');

    const { header, payload } = verifyHs256Jwt(res.body.token, TEST_JWT_SECRET);
    expect(header.alg).toBe('HS256');
    expect(header.typ).toBe('JWT');
    expect(payload.exp).toBeDefined();
    expect(payload.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it('includes the user ID and role in the JWT token payload', async () => {
    const app = createApp();
    const registeredUser = await registerTestUser(app);

    const res = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(200);

    const { payload } = verifyHs256Jwt(res.body.token, TEST_JWT_SECRET);
    expect(payload.userId).toBe(registeredUser.id);
    expect(payload.role).toBe('user');
  });

  it('does not return the password hash in the response', async () => {
    const app = createApp();
    await registerTestUser(app);

    const res = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(200);
    expect(res.body.password).toBeUndefined();
    expect(res.body.password_hash).toBeUndefined();
    expect(res.body.user?.password).toBeUndefined();
    expect(res.body.user?.password_hash).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('password_hash');
  });
});
