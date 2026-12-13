import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Phase 5 event ratings and reviews', () => {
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
    options: { name: string; email: string; isAdmin?: boolean }
  ) {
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
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: options.email, password });
    expect(loginRes.status).toBe(200);
    return { token: loginRes.body.token as string, user: loginRes.body.user };
  }

  async function createEventAndBooking(app: ReturnType<typeof createApp>) {
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-reviews@example.com',
      isAdmin: true,
    });
    const buyer = await createAuthUser(app, {
      name: 'Buyer',
      email: 'buyer-reviews@example.com',
    });
    const outsider = await createAuthUser(app, {
      name: 'Outsider',
      email: 'outsider-reviews@example.com',
    });

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-REV-001',
        name: 'Reviewable Night',
        venue: 'City Hall',
        category: 'Music',
        eventDateTime: '2030-11-01T18:00:00.000Z',
        ticketPrice: 100,
        availableSeats: 20,
      });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.body.event.id as number;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ tickets: 1 });
    expect(bookRes.status).toBe(201);

    return { admin, buyer, outsider, eventId, booking: bookRes.body.booking };
  }

  it('blocks review creation without a confirmed booking for the event', async () => {
    const app = createApp();
    const { outsider, eventId } = await createEventAndBooking(app);

    const res = await request(app)
      .post(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ rating: 5, body: 'Great show' });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/confirmed booking/i);
  });

  it('allows a confirmed booking holder to create, edit and delete their review', async () => {
    const app = createApp();
    const { buyer, eventId } = await createEventAndBooking(app);

    const createRes = await request(app)
      .post(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 4, body: 'Solid night' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.review).toMatchObject({
      eventId,
      rating: 4,
      body: 'Solid night',
      moderationStatus: 'pending',
    });
    expect(createRes.body.review.id).toBeTruthy();
    const reviewId = createRes.body.review.id as number;

    const listPublic = await request(app)
      .get(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(listPublic.status).toBe(200);
    expect(listPublic.body.reviews).toEqual([]);

    const editRes = await request(app)
      .put(`/api/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 5, body: 'Even better' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.review).toMatchObject({
      id: reviewId,
      rating: 5,
      body: 'Even better',
    });

    const deleteRes = await request(app)
      .delete(`/api/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.deleted).toBe(true);
  });

  it('rejects non-owner edit/delete and supports admin moderation hide/approve', async () => {
    const app = createApp();
    const { admin, buyer, outsider, eventId } = await createEventAndBooking(app);

    const createRes = await request(app)
      .post(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 3, body: 'Okay' });
    expect(createRes.status).toBe(201);
    const reviewId = createRes.body.review.id as number;

    const outsiderEdit = await request(app)
      .put(`/api/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ rating: 1, body: 'Hijacked' });
    expect(outsiderEdit.status).toBe(403);

    const outsiderDelete = await request(app)
      .delete(`/api/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderDelete.status).toBe(403);

    const approveRes = await request(app)
      .patch(`/api/admin/reviews/${reviewId}/moderate`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ moderationStatus: 'approved' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.review.moderationStatus).toBe('approved');

    const listed = await request(app)
      .get(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(listed.status).toBe(200);
    expect(listed.body.reviews).toHaveLength(1);
    expect(listed.body.reviews[0]).toMatchObject({
      id: reviewId,
      rating: 3,
      body: 'Okay',
      moderationStatus: 'approved',
    });

    const hideRes = await request(app)
      .patch(`/api/admin/reviews/${reviewId}/moderate`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ moderationStatus: 'hidden' });
    expect(hideRes.status).toBe(200);
    expect(hideRes.body.review.moderationStatus).toBe('hidden');

    const listedHidden = await request(app)
      .get(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(listedHidden.status).toBe(200);
    expect(listedHidden.body.reviews).toEqual([]);

    const nonAdminModerate = await request(app)
      .patch(`/api/admin/reviews/${reviewId}/moderate`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ moderationStatus: 'approved' });
    expect(nonAdminModerate.status).toBe(403);
  });

  it('rejects cancelled bookings for review eligibility and invalid ratings', async () => {
    const app = createApp();
    const { admin, buyer, eventId, booking } = await createEventAndBooking(app);

    const cancelRes = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(cancelRes.status).toBe(200);

    const afterCancel = await request(app)
      .post(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 5, body: 'Still reviewing' });
    expect(afterCancel.status).toBe(403);

    const event2Res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-REV-002',
        name: 'Second Review Night',
        venue: 'City Hall',
        category: 'Music',
        eventDateTime: '2030-12-01T18:00:00.000Z',
        ticketPrice: 120,
        availableSeats: 20,
      });
    expect(event2Res.status).toBe(201);
    const eventId2 = event2Res.body.event.id as number;

    const book2 = await request(app)
      .post(`/api/events/${eventId2}/book`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ tickets: 1 });
    expect(book2.status).toBe(201);

    const badRating = await request(app)
      .post(`/api/events/${eventId2}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 6, body: 'Too high' });
    expect(badRating.status).toBe(400);
  });
});
