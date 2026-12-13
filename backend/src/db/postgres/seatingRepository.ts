import {
  HOLD_DURATION_MS,
  type CategoryInput,
  type CreateHoldResult,
  type SeatHoldRecord,
  type SeatInput,
  type SeatRecord,
  type SeatStatus,
  type SeatingMode,
  type TicketCategoryRecord,
  type UpsertSeatingResult,
} from '../seatingRepository';
import { toMoneyNumber } from './money';
import { isPool, type PostgresExecutor, withTransaction } from './types';

function toIsoString(value: string | Date): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value;
}

function mapCategory(row: {
  id: number;
  event_id: number;
  code: string;
  name: string;
  price: string | number;
  capacity: number;
  available_count: number;
  sort_order: number;
}): TicketCategoryRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    code: row.code,
    name: row.name,
    price: toMoneyNumber(row.price),
    capacity: row.capacity,
    availableCount: row.available_count,
    sortOrder: row.sort_order,
  };
}

function mapSeat(row: {
  id: number;
  event_id: number;
  ticket_category_id: number;
  category_code: string;
  section: string;
  row_label: string;
  seat_number: string;
  status: SeatStatus;
  is_accessible: boolean;
}): SeatRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    ticketCategoryId: row.ticket_category_id,
    categoryCode: row.category_code,
    section: row.section,
    rowLabel: row.row_label,
    seatNumber: row.seat_number,
    status: row.status,
    isAccessible: Boolean(row.is_accessible),
  };
}

export async function getEventSeatingMode(
  db: PostgresExecutor,
  eventId: number
): Promise<SeatingMode | null> {
  const result = await db.query<{ seating_mode: SeatingMode }>(
    `SELECT seating_mode FROM events WHERE id = $1`,
    [eventId]
  );
  return result.rows[0]?.seating_mode ?? null;
}

export async function listTicketCategories(
  db: PostgresExecutor,
  eventId: number
): Promise<TicketCategoryRecord[]> {
  const result = await db.query<{
    id: number;
    event_id: number;
    code: string;
    name: string;
    price: string | number;
    capacity: number;
    available_count: number;
    sort_order: number;
  }>(
    `SELECT id, event_id, code, name, price, capacity, available_count, sort_order
     FROM ticket_categories
     WHERE event_id = $1
     ORDER BY sort_order ASC, id ASC`,
    [eventId]
  );
  return result.rows.map(mapCategory);
}

export async function listEventSeats(
  db: PostgresExecutor,
  eventId: number
): Promise<{ seatingMode: SeatingMode; seats: SeatRecord[] }> {
  const mode = await getEventSeatingMode(db, eventId);
  if (!mode) {
    throw new Error('EVENT_NOT_FOUND');
  }

  await releaseExpiredHolds(db, new Date().toISOString());

  const result = await db.query<{
    id: number;
    event_id: number;
    ticket_category_id: number;
    category_code: string;
    section: string;
    row_label: string;
    seat_number: string;
    status: SeatStatus;
    is_accessible: boolean;
  }>(
    `SELECT s.id, s.event_id, s.ticket_category_id, c.code AS category_code,
            s.section, s.row_label, s.seat_number, s.status, s.is_accessible
     FROM seats s
     JOIN ticket_categories c ON c.id = s.ticket_category_id
     WHERE s.event_id = $1
     ORDER BY c.sort_order ASC, s.section ASC, s.row_label ASC, s.seat_number ASC`,
    [eventId]
  );

  return { seatingMode: mode, seats: result.rows.map(mapSeat) };
}

export async function upsertEventSeating(
  db: PostgresExecutor,
  input: {
    eventId: number;
    seatingMode: SeatingMode;
    categories: CategoryInput[];
    seats: SeatInput[];
    layoutConfig?: unknown;
  }
): Promise<UpsertSeatingResult> {
  try {
    return await withTransaction(db, async (client) => {
      const event = await client.query<{ id: number }>(
        `SELECT id FROM events WHERE id = $1`,
        [input.eventId]
      );
      if (!event.rows[0]) {
        return { ok: false, reason: 'not_found' };
      }

      if (input.seatingMode === 'reserved') {
        if (!input.categories.length || !input.seats.length) {
          return { ok: false, reason: 'invalid' };
        }
      }

      const booked = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM booking_seats bs
         JOIN seats s ON s.id = bs.seat_id
         WHERE s.event_id = $1`,
        [input.eventId]
      );
      if (Number(booked.rows[0].count) > 0) {
        return { ok: false, reason: 'has_bookings' };
      }

      await client.query(
        `DELETE FROM seat_hold_items
         WHERE hold_id IN (SELECT id FROM seat_holds WHERE event_id = $1)`,
        [input.eventId]
      );
      await client.query(`DELETE FROM seat_holds WHERE event_id = $1`, [input.eventId]);
      await client.query(`DELETE FROM seats WHERE event_id = $1`, [input.eventId]);
      await client.query(`DELETE FROM ticket_categories WHERE event_id = $1`, [input.eventId]);

      const categoryIds = new Map<string, number>();
      let totalCapacity = 0;

      for (const [index, category] of input.categories.entries()) {
        const inserted = await client.query<{ id: number }>(
          `INSERT INTO ticket_categories (
             event_id, code, name, price, capacity, available_count, sort_order
           ) VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [
            input.eventId,
            category.code.toUpperCase(),
            category.name,
            category.price,
            category.capacity,
            category.capacity,
            category.sortOrder ?? index + 1,
          ]
        );
        categoryIds.set(category.code.toUpperCase(), inserted.rows[0].id);
        totalCapacity += category.capacity;
      }

      for (const seat of input.seats) {
        const categoryId = categoryIds.get(seat.categoryCode.toUpperCase());
        if (!categoryId) {
          throw new Error('INVALID_CATEGORY');
        }
        const isAccessible = Boolean(seat.isAccessible || seat.status === 'accessible');
        const status: SeatStatus = isAccessible ? 'accessible' : seat.status ?? 'available';
        await client.query(
          `INSERT INTO seats (
             event_id, ticket_category_id, section, row_label, seat_number, status, is_accessible
           ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            input.eventId,
            categoryId,
            seat.section,
            seat.rowLabel,
            seat.seatNumber,
            status,
            isAccessible,
          ]
        );
      }

      if (input.seatingMode === 'reserved') {
        await client.query(
          `UPDATE events
           SET seating_mode = $1, layout_config = $2, available_seats = $3
           WHERE id = $4`,
          [
            input.seatingMode,
            input.layoutConfig ? JSON.stringify(input.layoutConfig) : null,
            totalCapacity,
            input.eventId,
          ]
        );
      } else {
        await client.query(
          `UPDATE events
           SET seating_mode = $1, layout_config = $2
           WHERE id = $3`,
          [
            input.seatingMode,
            input.layoutConfig ? JSON.stringify(input.layoutConfig) : null,
            input.eventId,
          ]
        );
      }

      const categories = await listTicketCategories(client, input.eventId);
      return {
        ok: true,
        categories,
        seatCount: input.seats.length,
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'INVALID_CATEGORY') {
      return { ok: false, reason: 'invalid' };
    }
    throw error;
  }
}

export async function createSeatHold(
  db: PostgresExecutor,
  input: {
    userId: number;
    eventId: number;
    seatIds: number[];
    nowUtcIso: string;
  }
): Promise<CreateHoldResult> {
  try {
    return await withTransaction(db, async (client) => {
      await releaseExpiredHoldsInternal(client, input.nowUtcIso);

      const eventResult = await client.query<{ id: number; seating_mode: SeatingMode }>(
        `SELECT id, seating_mode FROM events WHERE id = $1`,
        [input.eventId]
      );
      const event = eventResult.rows[0];
      if (!event) return { ok: false, reason: 'not_found' };
      if (event.seating_mode !== 'reserved') return { ok: false, reason: 'not_reserved' };
      if (!input.seatIds.length || new Set(input.seatIds).size !== input.seatIds.length) {
        return { ok: false, reason: 'invalid' };
      }

      const seatsResult = await client.query<{
        id: number;
        ticket_category_id: number;
        status: SeatStatus;
      }>(
        `SELECT id, ticket_category_id, status
         FROM seats
         WHERE event_id = $1 AND id = ANY($2::int[])`,
        [input.eventId, input.seatIds]
      );

      if (seatsResult.rows.length !== input.seatIds.length) {
        return { ok: false, reason: 'invalid' };
      }

      if (
        seatsResult.rows.some(
          (seat) => seat.status !== 'available' && seat.status !== 'accessible'
        )
      ) {
        return { ok: false, reason: 'unavailable' };
      }

      const expiresAt = new Date(
        new Date(input.nowUtcIso).getTime() + HOLD_DURATION_MS
      ).toISOString();

      const holdInsert = await client.query<{ id: number }>(
        `INSERT INTO seat_holds (user_id, event_id, status, expires_at)
         VALUES ($1, $2, 'active', $3)
         RETURNING id`,
        [input.userId, input.eventId, expiresAt]
      );
      const holdId = holdInsert.rows[0].id;

      const categoryCounts = new Map<number, number>();
      for (const seat of seatsResult.rows) {
        const seatUpdate = await client.query(
          `UPDATE seats SET status = 'held'
           WHERE id = $1 AND status IN ('available', 'accessible')`,
          [seat.id]
        );
        if (seatUpdate.rowCount === 0) {
          throw new Error('CATEGORY_UNAVAILABLE');
        }
        await client.query(
          `INSERT INTO seat_hold_items (hold_id, seat_id, ticket_category_id)
           VALUES ($1, $2, $3)`,
          [holdId, seat.id, seat.ticket_category_id]
        );
        categoryCounts.set(
          seat.ticket_category_id,
          (categoryCounts.get(seat.ticket_category_id) ?? 0) + 1
        );
      }

      for (const [categoryId, count] of categoryCounts) {
        const updated = await client.query(
          `UPDATE ticket_categories
           SET available_count = available_count - $1
           WHERE id = $2 AND available_count >= $1`,
          [count, categoryId]
        );
        if (updated.rowCount === 0) {
          throw new Error('CATEGORY_UNAVAILABLE');
        }
      }

      return {
        ok: true,
        hold: {
          id: holdId,
          userId: input.userId,
          eventId: input.eventId,
          status: 'active',
          expiresAt,
          seatIds: input.seatIds,
        } satisfies SeatHoldRecord,
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'CATEGORY_UNAVAILABLE') {
      return { ok: false, reason: 'unavailable' };
    }
    throw error;
  }
}

async function releaseExpiredHoldsInternal(
  db: PostgresExecutor,
  nowUtcIso: string
): Promise<number> {
  const expired = await db.query<{ id: number }>(
    `SELECT id FROM seat_holds
     WHERE status = 'active' AND expires_at <= $1::timestamptz`,
    [nowUtcIso]
  );

  let released = 0;
  for (const hold of expired.rows) {
    const items = await db.query<{
      seat_id: number;
      ticket_category_id: number;
      is_accessible: boolean;
    }>(
      `SELECT shi.seat_id, shi.ticket_category_id, s.is_accessible
       FROM seat_hold_items shi
       JOIN seats s ON s.id = shi.seat_id
       WHERE shi.hold_id = $1`,
      [hold.id]
    );

    for (const item of items.rows) {
      const restoreStatus = item.is_accessible ? 'accessible' : 'available';
      await db.query(
        `UPDATE seats SET status = $1 WHERE id = $2 AND status = 'held'`,
        [restoreStatus, item.seat_id]
      );
      await db.query(
        `UPDATE ticket_categories SET available_count = available_count + 1 WHERE id = $1`,
        [item.ticket_category_id]
      );
    }

    await db.query(
      `UPDATE seat_holds SET status = 'expired' WHERE id = $1 AND status = 'active'`,
      [hold.id]
    );
    released += 1;
  }
  return released;
}

export async function releaseExpiredHolds(
  db: PostgresExecutor,
  nowUtcIso: string
): Promise<number> {
  // Avoid nested BEGIN when already inside withTransaction(client).
  if (!isPool(db)) {
    return releaseExpiredHoldsInternal(db, nowUtcIso);
  }
  return withTransaction(db, async (client) => releaseExpiredHoldsInternal(client, nowUtcIso));
}

export async function releaseHoldForUser(
  db: PostgresExecutor,
  input: {
    holdId: number;
    userId: number;
    nowUtcIso: string;
  }
): Promise<{ ok: true } | { ok: false; reason: 'not_found' | 'forbidden' | 'not_active' }> {
  return withTransaction(db, async (client) => {
    await releaseExpiredHoldsInternal(client, input.nowUtcIso);
    const holdResult = await client.query<{ id: number; user_id: number; status: string }>(
      `SELECT id, user_id, status FROM seat_holds WHERE id = $1`,
      [input.holdId]
    );
    const hold = holdResult.rows[0];
    if (!hold) return { ok: false, reason: 'not_found' };
    if (hold.user_id !== input.userId) return { ok: false, reason: 'forbidden' };
    if (hold.status !== 'active') return { ok: false, reason: 'not_active' };

    const items = await client.query<{
      seat_id: number;
      ticket_category_id: number;
      is_accessible: boolean;
    }>(
      `SELECT shi.seat_id, shi.ticket_category_id, s.is_accessible
       FROM seat_hold_items shi
       JOIN seats s ON s.id = shi.seat_id
       WHERE shi.hold_id = $1`,
      [hold.id]
    );

    for (const item of items.rows) {
      const restoreStatus = item.is_accessible ? 'accessible' : 'available';
      await client.query(
        `UPDATE seats SET status = $1 WHERE id = $2 AND status = 'held'`,
        [restoreStatus, item.seat_id]
      );
      await client.query(
        `UPDATE ticket_categories SET available_count = available_count + 1 WHERE id = $1`,
        [item.ticket_category_id]
      );
    }

    await client.query(`UPDATE seat_holds SET status = 'released' WHERE id = $1`, [hold.id]);
    return { ok: true };
  });
}

export { toIsoString };
