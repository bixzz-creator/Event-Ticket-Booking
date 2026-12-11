import type { Express } from 'express';
import type { Pool } from 'pg';
import request from 'supertest';

export const TEST_JWT_SECRET = 'test-jwt-secret-key';

export interface EventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
}

export interface EventResponse extends EventInput {
  id: number;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
}

export const defaultEvent: EventInput = {
  eventCode: 'EVT-PG-API-001',
  name: 'Championship Finals',
  venue: 'National Stadium',
  category: 'Sports',
  eventDateTime: '2027-11-15T18:00:00.000Z',
  ticketPrice: 50,
  availableSeats: 10,
};

export async function createAuthUser(
  app: Express,
  pool: Pool,
  options: { name: string; email: string; password?: string; isAdmin?: boolean }
): Promise<{ token: string; user: AuthUser }> {
  const password = options.password ?? 'Password123';
  const registerRes = await request(app).post('/api/auth/register').send({
    name: options.name,
    email: options.email,
    password,
  });
  expect(registerRes.status).toBe(201);

  if (options.isAdmin) {
    await pool.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [registerRes.body.user.id]);
  }

  const loginRes = await request(app).post('/api/auth/login').send({
    email: options.email,
    password,
  });
  expect(loginRes.status).toBe(200);

  return {
    token: loginRes.body.token as string,
    user: loginRes.body.user as AuthUser,
  };
}

export async function createEventAsAdmin(
  app: Express,
  adminToken: string,
  overrides: Partial<EventInput> = {}
): Promise<EventResponse> {
  const res = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...defaultEvent, ...overrides });
  expect(res.status).toBe(201);
  return res.body.event as EventResponse;
}

export async function bookTickets(
  app: Express,
  token: string,
  eventId: number,
  ticketCount: number
) {
  return request(app)
    .post(`/api/events/${eventId}/book`)
    .set('Authorization', `Bearer ${token}`)
    .send({ ticketCount });
}
