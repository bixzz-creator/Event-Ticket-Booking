import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Phase 6 help center, support tickets and demo chatbot', () => {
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
    return {
      token: loginRes.body.token as string,
      user: loginRes.body.user as { id: number; email: string; name: string },
    };
  }

  it('lists seeded help FAQs and supports case-insensitive search', async () => {
    const app = createApp();

    const all = await request(app).get('/api/support/faqs');
    expect(all.status).toBe(200);
    expect(all.body.faqs.length).toBeGreaterThanOrEqual(5);
    expect(all.body.faqs[0]).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        category: expect.any(String),
        question: expect.any(String),
        answer: expect.any(String),
      })
    );

    const refundSearch = await request(app).get('/api/support/faqs').query({ q: 'refund' });
    expect(refundSearch.status).toBe(200);
    expect(refundSearch.body.faqs.length).toBeGreaterThanOrEqual(1);
    expect(
      refundSearch.body.faqs.every(
        (faq: { question: string; answer: string; category: string }) =>
          /refund/i.test(`${faq.question} ${faq.answer} ${faq.category}`)
      )
    ).toBe(true);
  });

  it('answers common questions through the local rule-based demo chatbot', async () => {
    const app = createApp();

    const bookingReply = await request(app)
      .post('/api/support/chatbot')
      .send({ message: 'How do I book tickets?' });
    expect(bookingReply.status).toBe(200);
    expect(bookingReply.body.notice).toMatch(/demo|rule|simulat/i);
    expect(bookingReply.body.reply).toMatch(/book|event|seat/i);
    expect(bookingReply.body.matchedRule).toBeTruthy();

    const refundReply = await request(app)
      .post('/api/support/chatbot')
      .send({ message: 'I need a refund for my booking' });
    expect(refundReply.status).toBe(200);
    expect(refundReply.body.reply).toMatch(/refund/i);

    const fallback = await request(app)
      .post('/api/support/chatbot')
      .send({ message: 'zzzz unrelated gibberish xyz' });
    expect(fallback.status).toBe(200);
    expect(fallback.body.reply).toMatch(/help center|support ticket|faq/i);
    expect(fallback.body.matchedRule).toBe('fallback');

    const invalid = await request(app).post('/api/support/chatbot').send({ message: '  ' });
    expect(invalid.status).toBe(400);
  });

  it('lets users create support tickets, track status, and add follow-up messages', async () => {
    const app = createApp();
    const user = await createAuthUser(app, {
      name: 'Ticket User',
      email: 'ticket-user@example.com',
    });

    expect((await request(app).get('/api/support/tickets')).status).toBe(401);

    const createRes = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        subject: 'Cannot download ticket',
        message: 'My PDF download button does nothing.',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.ticket).toMatchObject({
      subject: 'Cannot download ticket',
      status: 'open',
      userId: user.user.id,
    });
    expect(createRes.body.ticket.messages).toHaveLength(1);
    expect(createRes.body.ticket.messages[0]).toMatchObject({
      body: 'My PDF download button does nothing.',
      senderRole: 'user',
    });

    const listRes = await request(app)
      .get('/api/support/tickets')
      .set('Authorization', `Bearer ${user.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.tickets).toHaveLength(1);
    expect(listRes.body.tickets[0].status).toBe('open');

    const ticketId = createRes.body.ticket.id as number;
    const detailRes = await request(app)
      .get(`/api/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.ticket.messages).toHaveLength(1);

    const followUp = await request(app)
      .post(`/api/support/tickets/${ticketId}/messages`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ message: 'Still broken on mobile.' });
    expect(followUp.status).toBe(201);
    expect(followUp.body.ticket.messages).toHaveLength(2);
    expect(followUp.body.ticket.status).toBe('open');
  });

  it('allows admins to reply and update ticket status', async () => {
    const app = createApp();
    const admin = await createAuthUser(app, {
      name: 'Support Admin',
      email: 'support-admin@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, {
      name: 'Customer',
      email: 'customer-support@example.com',
    });

    const createRes = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        subject: 'Payment confusion',
        message: 'Was my UPI demo charge real?',
      });
    expect(createRes.status).toBe(201);
    const ticketId = createRes.body.ticket.id as number;

    const forbidden = await request(app)
      .post(`/api/admin/support/tickets/${ticketId}/replies`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ message: 'Nope', status: 'resolved' });
    expect(forbidden.status).toBe(403);

    const adminList = await request(app)
      .get('/api/admin/support/tickets')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.tickets.length).toBeGreaterThanOrEqual(1);

    const replyRes = await request(app)
      .post(`/api/admin/support/tickets/${ticketId}/replies`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        message: 'All EventHub payments are simulated demo charges.',
        status: 'resolved',
      });
    expect(replyRes.status).toBe(201);
    expect(replyRes.body.ticket.status).toBe('resolved');
    expect(replyRes.body.ticket.messages.at(-1)).toMatchObject({
      senderRole: 'admin',
      body: 'All EventHub payments are simulated demo charges.',
    });

    const userDetail = await request(app)
      .get(`/api/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(userDetail.body.ticket.status).toBe('resolved');
    expect(userDetail.body.ticket.messages).toHaveLength(2);
  });

  it('rejects invalid ticket payloads and hides other users tickets', async () => {
    const app = createApp();
    const alice = await createAuthUser(app, {
      name: 'Alice',
      email: 'alice-support@example.com',
    });
    const bob = await createAuthUser(app, {
      name: 'Bob',
      email: 'bob-support@example.com',
    });

    const bad = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ subject: '', message: '' });
    expect(bad.status).toBe(400);

    const createRes = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ subject: 'Private issue', message: 'Only Alice should see this.' });
    const ticketId = createRes.body.ticket.id as number;

    const bobDetail = await request(app)
      .get(`/api/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobDetail.status).toBe(404);

    const bobMessage = await request(app)
      .post(`/api/support/tickets/${ticketId}/messages`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ message: 'Intrusion attempt' });
    expect(bobMessage.status).toBe(404);
  });
});
