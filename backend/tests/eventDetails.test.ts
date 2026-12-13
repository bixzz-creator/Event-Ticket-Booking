import request from 'supertest';
import { createApp } from '../src/app';
import { closeDatabase, getDatabase } from '../src/db/database';

describe('Event details API (/api/events/:id)', () => {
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

  async function authToken(app: ReturnType<typeof createApp>): Promise<string> {
    await request(app).post('/api/auth/register').send({
      name: 'Details User',
      email: 'details@example.com',
      password: 'Password123',
    });
    const login = await request(app).post('/api/auth/login').send({
      email: 'details@example.com',
      password: 'Password123',
    });
    return login.body.token as string;
  }

  function seedDetailedEvent(): number {
    const faqs = JSON.stringify([
      { question: 'Are cameras allowed?', answer: 'No professional cameras.' },
    ]);
    const performers = JSON.stringify([{ name: 'Asha Rao', role: 'Headliner' }]);
    const gallery = JSON.stringify([
      'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=1200',
    ]);

    const result = getDatabase()
      .prepare(
        `INSERT INTO events (
           event_code, name, venue, category, event_date_time, ticket_price, available_seats,
           city, description, cover_image_url, gallery_images, organizer_name, organizer_info,
           performers, duration_minutes, age_restriction, rules, cancellation_policy,
           accessibility_info, faqs, is_featured
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'DET-1',
        'Chennai Classical Evening',
        'Music Academy',
        'Music',
        '2027-10-10T13:30:00.000Z',
        1499,
        120,
        'Chennai',
        'A night of Carnatic fusion. Fictional demo event for EventHub.',
        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1600',
        gallery,
        'South Stage Collective',
        'Independent demo organizer based in Chennai.',
        performers,
        150,
        'All ages',
        'No outside food. Gate closes 30 minutes after start.',
        'Full refund up to 48 hours before showtime.',
        'Wheelchair accessible seating and elevators available.',
        faqs,
        1
      );
    return Number(result.lastInsertRowid);
  }

  it('requires authentication for event details and calendar download', async () => {
    const app = createApp();
    expect((await request(app).get('/api/events/1')).status).toBe(401);
    expect((await request(app).get('/api/events/1/calendar.ics')).status).toBe(401);
  });

  it('returns full event details with related metadata and records a recently viewed entry', async () => {
    const app = createApp();
    const token = await authToken(app);
    const eventId = seedDetailedEvent();

    getDatabase()
      .prepare(
        `INSERT INTO events (
           event_code, name, venue, category, event_date_time, ticket_price, available_seats, city
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'REL-1',
        'Related Music Night',
        'Other Hall',
        'Music',
        '2027-11-01T13:30:00.000Z',
        999,
        50,
        'Chennai'
      );

    const res = await request(app)
      .get(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({
      id: eventId,
      name: 'Chennai Classical Evening',
      city: 'Chennai',
      organizerName: 'South Stage Collective',
      durationMinutes: 150,
      ageRestriction: 'All ages',
      isFeatured: true,
    });
    expect(res.body.event.faqs[0].question).toMatch(/cameras/i);
    expect(res.body.event.performers[0].name).toBe('Asha Rao');
    expect(res.body.related.length).toBeGreaterThan(0);
    expect(res.body.reviews).toBeNull();

    const viewed = await request(app)
      .get('/api/me/recently-viewed')
      .set('Authorization', `Bearer ${token}`);
    expect(viewed.body.items.some((item: { id: number }) => item.id === eventId)).toBe(true);
  });

  it('downloads a valid ICS calendar file for the event', async () => {
    const app = createApp();
    const token = await authToken(app);
    const eventId = seedDetailedEvent();

    const res = await request(app)
      .get(`/api/events/${eventId}/calendar.ics`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/calendar/);
    expect(res.text).toContain('BEGIN:VCALENDAR');
    expect(res.text).toContain('SUMMARY:Chennai Classical Evening');
    expect(res.text).toContain('LOCATION:Music Academy');
  });
});
