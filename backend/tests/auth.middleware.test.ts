import express, { Response } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';
import {
  AuthenticatedRequest,
  authenticate,
  requireAdmin,
} from '../src/middleware/authMiddleware';

describe('JWT authentication and admin authorization middleware', () => {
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

  function createTestApp() {
    const app = createApp();
    const testRouter = express.Router();

    testRouter.get('/protected', authenticate, (req: AuthenticatedRequest, res: Response) => {
      res.status(200).json({ message: 'protected access granted', user: req.user });
    });

    testRouter.get(
      '/admin',
      authenticate,
      requireAdmin,
      (req: AuthenticatedRequest, res: Response) => {
        res.status(200).json({ message: 'admin access granted', user: req.user });
      }
    );

    app.use('/test', testRouter);
    return app;
  }

  async function registerAndLogin(
    app: ReturnType<typeof createTestApp>,
    options: { name?: string; email?: string; password?: string; promoteToAdmin?: boolean } = {}
  ) {
    const name = options.name ?? 'Alice Johnson';
    const email = options.email ?? 'alice@example.com';
    const password = options.password ?? 'Password123';

    const registerRes = await request(app).post('/api/auth/register').send({
      name,
      email,
      password,
    });
    expect(registerRes.status).toBe(201);

    const user = registerRes.body.user as { id: number; name: string; email: string; role: string };

    if (options.promoteToAdmin) {
      getDatabase().prepare(`UPDATE users SET role = 'admin' WHERE id = ?`).run(user.id);
    }

    const loginRes = await request(app).post('/api/auth/login').send({
      email,
      password,
    });
    expect(loginRes.status).toBe(200);

    return {
      token: loginRes.body.token as string,
      user: loginRes.body.user as { id: number; name: string; email: string; role: string },
    };
  }

  it('rejects a request without a token', async () => {
    const app = createTestApp();

    const res = await request(app).get('/test/protected');

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
  });

  it.each([
    ['malformed token', 'Bearer not-a-valid-jwt'],
    ['missing Bearer prefix', 'some.jwt.token'],
    [
      'token signed with wrong secret',
      `Bearer ${jwt.sign({ userId: 1, role: 'user' }, 'wrong-secret', { expiresIn: '1h' })}`,
    ],
  ])('rejects a request with an invalid token (%s)', async (_label, authHeader) => {
    const app = createTestApp();

    const res = await request(app).get('/test/protected').set('Authorization', authHeader);

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
  });

  it('rejects a request with an expired token', async () => {
    const app = createTestApp();
    const { user } = await registerAndLogin(app);

    const expiredToken = jwt.sign({ userId: user.id, role: user.role }, TEST_JWT_SECRET, {
      expiresIn: '-10s',
    });

    const res = await request(app)
      .get('/test/protected')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
  });

  it('allows access with a valid token', async () => {
    const app = createTestApp();
    const { token, user } = await registerAndLogin(app);

    const res = await request(app)
      .get('/test/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('protected access granted');
    expect(res.body.user).toMatchObject({
      id: user.id,
      email: user.email,
      role: 'user',
    });
  });

  it('prevents normal users from accessing admin routes', async () => {
    const app = createTestApp();
    const { token } = await registerAndLogin(app);

    const res = await request(app)
      .get('/test/admin')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toBeDefined();
  });

  it('allows admin users to access admin routes', async () => {
    const app = createTestApp();
    const { token, user } = await registerAndLogin(app, {
      name: 'Admin User',
      email: 'admin@example.com',
      promoteToAdmin: true,
    });

    const res = await request(app)
      .get('/test/admin')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('admin access granted');
    expect(res.body.user).toMatchObject({
      id: user.id,
      email: 'admin@example.com',
      role: 'admin',
    });
  });

  it('rejects tokens for users who no longer exist', async () => {
    const app = createTestApp();
    const { token, user } = await registerAndLogin(app);

    getDatabase().prepare('DELETE FROM users WHERE id = ?').run(user.id);

    const res = await request(app)
      .get('/test/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
  });
});
