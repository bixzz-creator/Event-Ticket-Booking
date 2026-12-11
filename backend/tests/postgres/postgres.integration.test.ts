import bcrypt from 'bcrypt';
import {
  cancelBookingAtomic,
  createBookingAtomic,
} from '../../src/db/postgres/bookingRepository';
import { PostgresNotImplementedError } from '../../src/db/postgres/errors';
import { createEvent, findEventById } from '../../src/db/postgres/eventRepository';
import { initializePostgresSchema, resetPostgresSchema } from '../../src/db/postgres/schema';
import { createUser, findUserByEmail } from '../../src/db/postgres/userRepository';
import {
  assertTestDatabaseConnectivity,
  closeTestPool,
  getTestPool,
  REQUIRED_TEST_DATABASE_NAME,
  resolveTestDatabaseUrl,
  withTestClient,
} from './pgTestEnv';

describe('PostgreSQL integration (Neon TEST_DATABASE_URL)', () => {
  const futureEventDate = '2027-11-15T18:00:00.000Z';
  const nowUtcIso = '2026-12-11T12:00:00.000Z';

  beforeAll(async () => {
    // Safety + connectivity must succeed in Red phase (configuration is not the failure mode).
    const testUrl = resolveTestDatabaseUrl();
    expect(testUrl).toMatch(/^postgres(ql)?:\/\//i);
    expect(testUrl).toContain(`/${REQUIRED_TEST_DATABASE_NAME}`);
    expect(testUrl).not.toEqual(process.env.DATABASE_URL);
    expect(testUrl).not.toEqual(process.env.DATABASE_URL_POOLED);

    const identity = await assertTestDatabaseConnectivity();
    expect(identity.database).toBe(REQUIRED_TEST_DATABASE_NAME);
  });

  afterAll(async () => {
    await closeTestPool();
  });

  beforeEach(async () => {
    const pool = getTestPool();
    await resetPostgresSchema(pool);
    await initializePostgresSchema(pool);
  });

  it('initializes users, events, and bookings tables with required constraints', async () => {
    await withTestClient(async (client) => {
      const tables = await client.query<{ table_name: string }>(
        `SELECT table_name
         FROM information_schema.tables
         WHERE table_schema = 'public'
           AND table_name = ANY($1::text[])
         ORDER BY table_name`,
        [['bookings', 'events', 'users']]
      );

      expect(tables.rows.map((row) => row.table_name)).toEqual(['bookings', 'events', 'users']);

      const emailUnique = await client.query(
        `SELECT 1
         FROM pg_constraint c
         JOIN pg_class t ON c.conrelid = t.oid
         WHERE t.relname = 'users'
           AND c.contype IN ('u', 'x')
           AND pg_get_constraintdef(c.oid) ILIKE '%email%'`
      );
      expect(emailUnique.rowCount).toBeGreaterThan(0);

      const eventCodeUnique = await client.query(
        `SELECT 1
         FROM pg_constraint c
         JOIN pg_class t ON c.conrelid = t.oid
         WHERE t.relname = 'events'
           AND c.contype IN ('u', 'x')
           AND pg_get_constraintdef(c.oid) ILIKE '%event_code%'`
      );
      expect(eventCodeUnique.rowCount).toBeGreaterThan(0);
    });
  });

  it('registers a user and persists the public profile fields', async () => {
    const pool = getTestPool();
    const passwordHash = await bcrypt.hash('Password123', 10);

    const user = await createUser(pool, {
      name: 'Alice Johnson',
      email: 'alice@example.com',
      passwordHash,
    });

    expect(user).toMatchObject({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      role: 'user',
    });
    expect(user.id).toBeGreaterThan(0);

    const found = await findUserByEmail(pool, 'alice@example.com');
    expect(found).toMatchObject({
      id: user.id,
      name: 'Alice Johnson',
      email: 'alice@example.com',
      role: 'user',
    });
  });

  it('rejects duplicate email registration via unique constraint', async () => {
    const pool = getTestPool();
    const passwordHash = await bcrypt.hash('Password123', 10);

    await createUser(pool, {
      name: 'Alice Johnson',
      email: 'alice@example.com',
      passwordHash,
    });

    await expect(
      createUser(pool, {
        name: 'Alice Clone',
        email: 'Alice@example.com',
        passwordHash,
      })
    ).rejects.toMatchObject({
      code: '23505',
    });
  });

  it('creates an event and reads it back with numeric price precision', async () => {
    const pool = getTestPool();

    const created = await createEvent(pool, {
      eventCode: 'EVT-PG-001',
      name: 'Championship Finals',
      venue: 'National Stadium',
      category: 'Sports',
      eventDateTime: futureEventDate,
      ticketPrice: 1499.5,
      availableSeats: 10,
    });

    expect(created.id).toBeGreaterThan(0);
    expect(created.ticketPrice).toBeCloseTo(1499.5, 2);

    const found = await findEventById(pool, created.id);
    expect(found).toMatchObject({
      id: created.id,
      eventCode: 'EVT-PG-001',
      name: 'Championship Finals',
      availableSeats: 10,
    });
    expect(found?.ticketPrice).toBeCloseTo(1499.5, 2);
  });

  it('books tickets atomically and stores total_price with two-decimal precision', async () => {
    const pool = getTestPool();
    const passwordHash = await bcrypt.hash('Password123', 10);
    const user = await createUser(pool, {
      name: 'Buyer',
      email: 'buyer@example.com',
      passwordHash,
    });
    const event = await createEvent(pool, {
      eventCode: 'EVT-PG-BOOK',
      name: 'Precision Pricing Night',
      venue: 'Hall A',
      category: 'Music',
      eventDateTime: futureEventDate,
      ticketPrice: 333.33,
      availableSeats: 5,
    });

    const result = await createBookingAtomic(pool, {
      userId: user.id,
      eventId: event.id,
      ticketCount: 3,
      nowUtcIso,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.booking).toMatchObject({
      userId: user.id,
      eventId: event.id,
      ticketCount: 3,
      status: 'confirmed',
    });
    expect(result.booking.totalPrice).toBeCloseTo(999.99, 2);

    const seats = await findEventById(pool, event.id);
    expect(seats?.availableSeats).toBe(2);
  });

  it('rolls back a booking transaction so seats and bookings stay unchanged', async () => {
    const pool = getTestPool();
    const passwordHash = await bcrypt.hash('Password123', 10);
    const user = await createUser(pool, {
      name: 'Rollback User',
      email: 'rollback@example.com',
      passwordHash,
    });
    const event = await createEvent(pool, {
      eventCode: 'EVT-PG-ROLLBACK',
      name: 'Rollback Concert',
      venue: 'Hall B',
      category: 'Music',
      eventDateTime: futureEventDate,
      ticketPrice: 100,
      availableSeats: 4,
    });

    await withTestClient(async (client) => {
      try {
        await client.query('BEGIN');
        const seatUpdate = await client.query(
          `UPDATE events
           SET available_seats = available_seats - $1
           WHERE id = $2 AND available_seats >= $1
           RETURNING available_seats`,
          [2, event.id]
        );
        expect(seatUpdate.rowCount).toBe(1);

        await client.query(
          `INSERT INTO bookings (user_id, event_id, ticket_count, total_price, booking_date, status)
           VALUES ($1, $2, $3, $4, $5, 'confirmed')`,
          [user.id, event.id, 2, 200, nowUtcIso]
        );

        // Force failure after mutating seats/booking to prove rollback restores state.
        await client.query('SELECT 1/0');
        await client.query('COMMIT');
      } catch {
        await client.query('ROLLBACK');
      }
    });

    const seats = await findEventById(pool, event.id);
    expect(seats?.availableSeats).toBe(4);

    await withTestClient(async (client) => {
      const bookings = await client.query('SELECT count(*)::int AS count FROM bookings');
      expect(bookings.rows[0].count).toBe(0);
    });
  });

  it('prevents overselling under concurrent booking pressure', async () => {
    const pool = getTestPool();
    const passwordHash = await bcrypt.hash('Password123', 10);

    const users = [];
    for (let index = 0; index < 4; index += 1) {
      users.push(
        await createUser(pool, {
          name: `Racer ${index + 1}`,
          email: `racer${index + 1}@example.com`,
          passwordHash,
        })
      );
    }

    const event = await createEvent(pool, {
      eventCode: 'EVT-PG-RACE',
      name: 'Race Night',
      venue: 'Arena',
      category: 'Sports',
      eventDateTime: futureEventDate,
      ticketPrice: 50,
      availableSeats: 5,
    });

    const results = await Promise.all(
      users.map((user) =>
        createBookingAtomic(pool, {
          userId: user.id,
          eventId: event.id,
          ticketCount: 2,
          nowUtcIso,
        })
      )
    );

    const succeeded = results.filter((result) => result.ok);
    const rejected = results.filter(
      (result) => !result.ok && result.reason === 'insufficient_seats'
    );

    expect(succeeded).toHaveLength(2);
    expect(rejected).toHaveLength(2);

    const seats = await findEventById(pool, event.id);
    expect(seats?.availableSeats).toBe(1);
  });

  it('cancels a booking once and restores seats exactly once under concurrent cancel pressure', async () => {
    const pool = getTestPool();
    const passwordHash = await bcrypt.hash('Password123', 10);
    const user = await createUser(pool, {
      name: 'Cancel User',
      email: 'cancel@example.com',
      passwordHash,
    });
    const event = await createEvent(pool, {
      eventCode: 'EVT-PG-CANCEL',
      name: 'Cancel Night',
      venue: 'Hall C',
      category: 'Comedy',
      eventDateTime: futureEventDate,
      ticketPrice: 75,
      availableSeats: 10,
    });

    const booked = await createBookingAtomic(pool, {
      userId: user.id,
      eventId: event.id,
      ticketCount: 4,
      nowUtcIso,
    });
    expect(booked.ok).toBe(true);
    if (!booked.ok) {
      return;
    }

    const cancelResults = await Promise.all([
      cancelBookingAtomic(pool, {
        bookingId: booked.booking.id,
        userId: user.id,
        nowUtcIso,
      }),
      cancelBookingAtomic(pool, {
        bookingId: booked.booking.id,
        userId: user.id,
        nowUtcIso,
      }),
      cancelBookingAtomic(pool, {
        bookingId: booked.booking.id,
        userId: user.id,
        nowUtcIso,
      }),
    ]);

    const succeeded = cancelResults.filter((result) => result.ok);
    const duplicate = cancelResults.filter(
      (result) => !result.ok && result.reason === 'already_cancelled'
    );

    expect(succeeded).toHaveLength(1);
    expect(duplicate).toHaveLength(2);

    const seats = await findEventById(pool, event.id);
    expect(seats?.availableSeats).toBe(10);
  });

});

describe('PostgreSQL Red-phase error contract', () => {
  it('exposes PostgresNotImplementedError for unfinished adapters', () => {
    expect(() => {
      throw new PostgresNotImplementedError('example feature');
    }).toThrow(/PostgreSQL example feature is not implemented/);
  });
});
