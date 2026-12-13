import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Phase 4 digital tickets, QR verification and demo refunds', () => {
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

  async function createGaBooking(app: ReturnType<typeof createApp>) {
    const admin = await createAuthUser(app, {
      name: 'Admin',
      email: 'admin-tickets@example.com',
      isAdmin: true,
    });
    const user = await createAuthUser(app, {
      name: 'Buyer',
      email: 'buyer-tickets@example.com',
    });

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        eventCode: 'EVT-TKT-001',
        name: 'Ticketed Showcase',
        venue: 'City Hall',
        category: 'Music',
        eventDateTime: '2030-10-01T18:00:00.000Z',
        ticketPrice: 250,
        availableSeats: 10,
      });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.body.event.id as number;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);

    return { admin, user, eventId, booking: bookRes.body.booking };
  }

  it('issues unique demo ticket references with verifiable QR payloads for each admission', async () => {
    const app = createApp();
    const { user, booking } = await createGaBooking(app);

    const ticketsRes = await request(app)
      .get('/api/tickets/me')
      .set('Authorization', `Bearer ${user.token}`);
    expect(ticketsRes.status).toBe(200);
    expect(ticketsRes.body.notice).toMatch(/demo/i);
    expect(ticketsRes.body.tickets).toHaveLength(2);
    expect(ticketsRes.body.tickets[0].ticketRef).toMatch(/^EHTKT-/);
    expect(ticketsRes.body.tickets[0].bookingId).toBe(booking.id);
    expect(ticketsRes.body.tickets[0].qrPayload).toMatch(
      /^EHTKT-[A-F0-9]+:[a-f0-9]{64}$/
    );
    expect(ticketsRes.body.tickets[0].qrPayload).not.toMatch(/@|password|bearer|payment/i);
    expect(ticketsRes.body.tickets[0].status).toBe('valid');
    expect(ticketsRes.body.tickets[0].ticketRef).not.toBe(ticketsRes.body.tickets[1].ticketRef);
  });

  it('allows admin verification and one-time check-in by QR payload or manual ticket reference', async () => {
    const app = createApp();
    const { admin, user } = await createGaBooking(app);

    const ticketsRes = await request(app)
      .get('/api/tickets/me')
      .set('Authorization', `Bearer ${user.token}`);
    const ticket = ticketsRes.body.tickets[0];

    const verifyRes = await request(app)
      .post('/api/admin/tickets/verify')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ ticketRef: ticket.ticketRef });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.ticket.status).toBe('valid');
    expect(verifyRes.body.notice).toMatch(/demo/i);

    const checkInRes = await request(app)
      .post('/api/admin/tickets/check-in')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ qrPayload: ticket.qrPayload });
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.ticket.status).toBe('checked_in');

    const duplicate = await request(app)
      .post('/api/admin/tickets/check-in')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ ticketRef: ticket.ticketRef });
    expect(duplicate.status).toBe(409);

    const manual = await request(app)
      .post('/api/admin/tickets/verify')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ ticketRef: ticketsRes.body.tickets[1].ticketRef });
    expect(manual.status).toBe(200);
  });

  it('exposes downloadable demo PDF ticket and invoice endpoints', async () => {
    const app = createApp();
    const { user } = await createGaBooking(app);
    const ticketsRes = await request(app)
      .get('/api/tickets/me')
      .set('Authorization', `Bearer ${user.token}`);
    const ticketRef = ticketsRes.body.tickets[0].ticketRef as string;

    const pdfRes = await request(app)
      .get(`/api/tickets/${ticketRef}/pdf`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toMatch(/application\/pdf/);
    const pdfRaw = Buffer.isBuffer(pdfRes.body) ? pdfRes.body.toString('latin1') : pdfRes.text;
    expect(pdfRaw.startsWith('%PDF-')).toBe(true);
    expect(pdfRaw).toContain('%%EOF');
    expect(pdfRaw).toContain('EventHub');
    expect(pdfRaw).toContain(ticketRef);
    expect(pdfRaw).toContain('SIMULATED');

    const invoiceRes = await request(app)
      .get(`/api/tickets/${ticketRef}/invoice`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(invoiceRes.status).toBe(200);
    expect(invoiceRes.headers['content-type']).toMatch(/application\/pdf/);
    const invoiceRaw = Buffer.isBuffer(invoiceRes.body)
      ? invoiceRes.body.toString('latin1')
      : invoiceRes.text;
    expect(invoiceRaw.startsWith('%PDF-')).toBe(true);
    expect(invoiceRaw).toContain('%%EOF');
    expect(invoiceRaw).toContain('SIMULATED DEMO PAYMENT');
    expect(invoiceRaw).toContain(ticketRef);
  });

  it('creates a simulated refund once, invalidates tickets, and restores inventory exactly once', async () => {
    const app = createApp();
    const { admin, user, eventId, booking } = await createGaBooking(app);

    const refundRes = await request(app)
      .post(`/api/bookings/${booking.id}/refund`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ reason: 'Changed plans' });
    expect(refundRes.status).toBe(201);
    expect(refundRes.body.refund.status).toBe('completed');
    expect(refundRes.body.refund.amount).toBe(500);
    expect(refundRes.body.notice).toMatch(/demo|simulated/i);
    expect(refundRes.body.booking.status).toBe('cancelled');

    const seats = getDatabase()
      .prepare(`SELECT available_seats FROM events WHERE id = ?`)
      .get(eventId) as { available_seats: number };
    expect(seats.available_seats).toBe(10);

    const tickets = getDatabase()
      .prepare(`SELECT status FROM tickets WHERE booking_id = ?`)
      .all(booking.id) as Array<{ status: string }>;
    expect(tickets.every((ticket) => ticket.status === 'refunded')).toBe(true);

    const refundedRef = (
      getDatabase()
        .prepare(`SELECT ticket_ref FROM tickets WHERE booking_id = ? LIMIT 1`)
        .get(booking.id) as { ticket_ref: string }
    ).ticket_ref;
    const refundedCheckIn = await request(app)
      .post('/api/admin/tickets/check-in')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ ticketRef: refundedRef });
    expect(refundedCheckIn.status).toBe(409);

    const duplicateRefund = await request(app)
      .post(`/api/bookings/${booking.id}/refund`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ reason: 'Again' });
    expect(duplicateRefund.status).toBe(409);

    const seatsAfter = getDatabase()
      .prepare(`SELECT available_seats FROM events WHERE id = ?`)
      .get(eventId) as { available_seats: number };
    expect(seatsAfter.available_seats).toBe(10);
  });

  it('rejects check-in for a cancelled ticket', async () => {
    const app = createApp();
    const { admin, user, booking } = await createGaBooking(app);
    const cancelRes = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(cancelRes.status).toBe(200);

    const ticketRef = (
      getDatabase()
        .prepare(`SELECT ticket_ref FROM tickets WHERE booking_id = ? LIMIT 1`)
        .get(booking.id) as { ticket_ref: string }
    ).ticket_ref;
    const checkInRes = await request(app)
      .post('/api/admin/tickets/check-in')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ ticketRef });
    expect(checkInRes.status).toBe(409);
  });

  it('does not invent payment records for legacy GA bookings without checkout payments', async () => {
    const app = createApp();
    const { user, booking } = await createGaBooking(app);

    const payments = getDatabase()
      .prepare(`SELECT COUNT(*) AS count FROM demo_payments WHERE booking_id = ?`)
      .get(booking.id) as { count: number };
    expect(payments.count).toBe(0);

    const historyRes = await request(app)
      .get('/api/me/payments')
      .set('Authorization', `Bearer ${user.token}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.payments).toEqual([]);
    expect(historyRes.body.notice).toMatch(/demo/i);
  });
});
