import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Phase 5 user account profile and password', () => {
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
    options: { name: string; email: string; password?: string; isAdmin?: boolean }
  ) {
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
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: options.email, password });
    expect(loginRes.status).toBe(200);
    return {
      token: loginRes.body.token as string,
      user: loginRes.body.user,
      password,
    };
  }

  it('requires authentication for profile and password endpoints', async () => {
    const app = createApp();
    expect((await request(app).get('/api/me/profile')).status).toBe(401);
    expect((await request(app).put('/api/me/profile').send({ name: 'X' })).status).toBe(401);
    expect(
      (await request(app).put('/api/me/password').send({
        currentPassword: 'Password123',
        newPassword: 'NewPassword123',
      })).status
    ).toBe(401);
  });

  it('returns and updates name, preferred city and favorite categories', async () => {
    const app = createApp();
    const { token, user } = await createAuthUser(app, {
      name: 'Alice Johnson',
      email: 'alice-profile@example.com',
    });

    const initial = await request(app)
      .get('/api/me/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(initial.status).toBe(200);
    expect(initial.body.profile).toMatchObject({
      id: user.id,
      name: 'Alice Johnson',
      email: 'alice-profile@example.com',
      preferredCity: null,
      favoriteCategories: [],
    });
    expect(initial.body.profile.password_hash).toBeUndefined();

    const update = await request(app)
      .put('/api/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Alice Updated',
        preferredCity: 'Chennai',
        favoriteCategories: ['Music', 'Technology'],
      });
    expect(update.status).toBe(200);
    expect(update.body.profile).toMatchObject({
      id: user.id,
      name: 'Alice Updated',
      email: 'alice-profile@example.com',
      preferredCity: 'Chennai',
      favoriteCategories: ['Music', 'Technology'],
    });

    const reloaded = await request(app)
      .get('/api/me/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(reloaded.status).toBe(200);
    expect(reloaded.body.profile).toMatchObject({
      name: 'Alice Updated',
      preferredCity: 'Chennai',
      favoriteCategories: ['Music', 'Technology'],
    });
  });

  it('rejects invalid favorite categories payloads', async () => {
    const app = createApp();
    const { token } = await createAuthUser(app, {
      name: 'Bob',
      email: 'bob-profile@example.com',
    });

    const res = await request(app)
      .put('/api/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ favoriteCategories: 'Music' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/favoriteCategories/i);
  });

  it('changes password only when current password is correct (bcrypt, no OTP bypass)', async () => {
    const app = createApp();
    const { token, password } = await createAuthUser(app, {
      name: 'Carol',
      email: 'carol-pass@example.com',
      password: 'Password123',
    });

    const wrongCurrent = await request(app)
      .put('/api/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'WrongPassword',
        newPassword: 'NewPassword123',
      });
    expect(wrongCurrent.status).toBe(401);
    expect(wrongCurrent.body.error).toMatch(/current password/i);

    const missingCurrent = await request(app)
      .put('/api/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ newPassword: 'NewPassword123' });
    expect(missingCurrent.status).toBe(400);

    const shortNew = await request(app)
      .put('/api/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: password,
        newPassword: 'short',
      });
    expect(shortNew.status).toBe(400);

    const changed = await request(app)
      .put('/api/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: password,
        newPassword: 'NewPassword123',
      });
    expect(changed.status).toBe(200);
    expect(changed.body.message).toMatch(/password updated/i);

    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'carol-pass@example.com',
      password: 'Password123',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'carol-pass@example.com',
      password: 'NewPassword123',
    });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.token).toBeTruthy();
  });

  it('does not expose password reset or OTP recovery endpoints', async () => {
    const app = createApp();
    expect((await request(app).post('/api/auth/forgot-password').send({})).status).toBe(404);
    expect((await request(app).post('/api/auth/reset-password').send({})).status).toBe(404);
    expect((await request(app).post('/api/auth/demo-recovery/request').send({})).status).toBe(404);
    expect((await request(app).post('/api/auth/demo-recovery/verify').send({})).status).toBe(404);
  });
});
