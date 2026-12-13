import { getDatabase } from './database';

export const HOLD_DURATION_MS = 5 * 60 * 1000;

export type SeatStatus = 'available' | 'held' | 'booked' | 'reserved' | 'accessible';
export type SeatingMode = 'ga' | 'reserved';

export interface TicketCategoryRecord {
  id: number;
  eventId: number;
  code: string;
  name: string;
  price: number;
  capacity: number;
  availableCount: number;
  sortOrder: number;
}

export interface SeatRecord {
  id: number;
  eventId: number;
  ticketCategoryId: number;
  categoryCode: string;
  section: string;
  rowLabel: string;
  seatNumber: string;
  status: SeatStatus;
  isAccessible: boolean;
}

export interface SeatHoldRecord {
  id: number;
  userId: number;
  eventId: number;
  status: 'active' | 'converted' | 'expired' | 'released';
  expiresAt: string;
  seatIds: number[];
}

export interface CategoryInput {
  code: string;
  name: string;
  price: number;
  capacity: number;
  sortOrder?: number;
}

export interface SeatInput {
  categoryCode: string;
  section: string;
  rowLabel: string;
  seatNumber: string;
  status?: SeatStatus;
  isAccessible?: boolean;
}

function mapCategory(row: {
  id: number;
  event_id: number;
  code: string;
  name: string;
  price: number;
  capacity: number;
  available_count: number;
  sort_order: number;
}): TicketCategoryRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    code: row.code,
    name: row.name,
    price: Number(row.price),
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
  is_accessible: number;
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

export function getEventSeatingMode(eventId: number): SeatingMode | null {
  const row = getDatabase()
    .prepare(`SELECT seating_mode FROM events WHERE id = ?`)
    .get(eventId) as { seating_mode: SeatingMode } | undefined;
  return row?.seating_mode ?? null;
}

export function listTicketCategories(eventId: number): TicketCategoryRecord[] {
  const rows = getDatabase()
    .prepare(
      `SELECT id, event_id, code, name, price, capacity, available_count, sort_order
       FROM ticket_categories
       WHERE event_id = ?
       ORDER BY sort_order ASC, id ASC`
    )
    .all(eventId) as Array<{
    id: number;
    event_id: number;
    code: string;
    name: string;
    price: number;
    capacity: number;
    available_count: number;
    sort_order: number;
  }>;
  return rows.map(mapCategory);
}

export function listEventSeats(eventId: number): { seatingMode: SeatingMode; seats: SeatRecord[] } {
  const mode = getEventSeatingMode(eventId);
  if (!mode) {
    throw new Error('EVENT_NOT_FOUND');
  }

  releaseExpiredHolds(new Date().toISOString());

  const rows = getDatabase()
    .prepare(
      `SELECT s.id, s.event_id, s.ticket_category_id, c.code AS category_code,
              s.section, s.row_label, s.seat_number, s.status, s.is_accessible
       FROM seats s
       JOIN ticket_categories c ON c.id = s.ticket_category_id
       WHERE s.event_id = ?
       ORDER BY c.sort_order ASC, s.section ASC, s.row_label ASC, s.seat_number ASC`
    )
    .all(eventId) as Array<{
    id: number;
    event_id: number;
    ticket_category_id: number;
    category_code: string;
    section: string;
    row_label: string;
    seat_number: string;
    status: SeatStatus;
    is_accessible: number;
  }>;

  return { seatingMode: mode, seats: rows.map(mapSeat) };
}

export type UpsertSeatingResult =
  | { ok: true; categories: TicketCategoryRecord[]; seatCount: number }
  | { ok: false; reason: 'not_found' | 'invalid' | 'has_bookings' };

export function upsertEventSeating(input: {
  eventId: number;
  seatingMode: SeatingMode;
  categories: CategoryInput[];
  seats: SeatInput[];
  layoutConfig?: unknown;
}): UpsertSeatingResult {
  const db = getDatabase();

  const run = db.transaction((): UpsertSeatingResult => {
    const event = db.prepare(`SELECT id FROM events WHERE id = ?`).get(input.eventId) as
      | { id: number }
      | undefined;
    if (!event) return { ok: false, reason: 'not_found' };

    if (input.seatingMode === 'reserved') {
      if (!input.categories.length || !input.seats.length) {
        return { ok: false, reason: 'invalid' };
      }
    }

    const booked = db
      .prepare(
        `SELECT COUNT(*) AS count
         FROM booking_seats bs
         JOIN seats s ON s.id = bs.seat_id
         WHERE s.event_id = ?`
      )
      .get(input.eventId) as { count: number };
    if (booked.count > 0) {
      return { ok: false, reason: 'has_bookings' };
    }

    db.prepare(
      `DELETE FROM seat_hold_items
       WHERE hold_id IN (SELECT id FROM seat_holds WHERE event_id = ?)`
    ).run(input.eventId);
    db.prepare(`DELETE FROM seat_holds WHERE event_id = ?`).run(input.eventId);
    db.prepare(`DELETE FROM seats WHERE event_id = ?`).run(input.eventId);
    db.prepare(`DELETE FROM ticket_categories WHERE event_id = ?`).run(input.eventId);

    const categoryIds = new Map<string, number>();
    let totalCapacity = 0;

    for (const [index, category] of input.categories.entries()) {
      const result = db
        .prepare(
          `INSERT INTO ticket_categories (
             event_id, code, name, price, capacity, available_count, sort_order
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.eventId,
          category.code.toUpperCase(),
          category.name,
          category.price,
          category.capacity,
          category.capacity,
          category.sortOrder ?? index + 1
        );
      categoryIds.set(category.code.toUpperCase(), Number(result.lastInsertRowid));
      totalCapacity += category.capacity;
    }

    for (const seat of input.seats) {
      const categoryId = categoryIds.get(seat.categoryCode.toUpperCase());
      if (!categoryId) {
        throw new Error('INVALID_CATEGORY');
      }
      const isAccessible = Boolean(seat.isAccessible || seat.status === 'accessible');
      const status: SeatStatus = isAccessible ? 'accessible' : seat.status ?? 'available';
      db.prepare(
        `INSERT INTO seats (
           event_id, ticket_category_id, section, row_label, seat_number, status, is_accessible
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        input.eventId,
        categoryId,
        seat.section,
        seat.rowLabel,
        seat.seatNumber,
        status,
        isAccessible ? 1 : 0
      );
    }

    if (input.seatingMode === 'reserved') {
      db.prepare(
        `UPDATE events
         SET seating_mode = ?, layout_config = ?, available_seats = ?
         WHERE id = ?`
      ).run(
        input.seatingMode,
        input.layoutConfig ? JSON.stringify(input.layoutConfig) : null,
        totalCapacity,
        input.eventId
      );
    } else {
      db.prepare(
        `UPDATE events
         SET seating_mode = ?, layout_config = ?
         WHERE id = ?`
      ).run(
        input.seatingMode,
        input.layoutConfig ? JSON.stringify(input.layoutConfig) : null,
        input.eventId
      );
    }

    return {
      ok: true,
      categories: listTicketCategories(input.eventId),
      seatCount: input.seats.length,
    };
  });

  try {
    return run.immediate();
  } catch (error) {
    if (error instanceof Error && error.message === 'INVALID_CATEGORY') {
      return { ok: false, reason: 'invalid' };
    }
    throw error;
  }
}

export type CreateHoldResult =
  | { ok: true; hold: SeatHoldRecord }
  | { ok: false; reason: 'not_found' | 'not_reserved' | 'invalid' | 'unavailable' };

export function createSeatHold(input: {
  userId: number;
  eventId: number;
  seatIds: number[];
  nowUtcIso: string;
}): CreateHoldResult {
  const db = getDatabase();

  const run = db.transaction((): CreateHoldResult => {
    releaseExpiredHolds(input.nowUtcIso);

    const event = db
      .prepare(`SELECT id, seating_mode FROM events WHERE id = ?`)
      .get(input.eventId) as { id: number; seating_mode: SeatingMode } | undefined;
    if (!event) return { ok: false, reason: 'not_found' };
    if (event.seating_mode !== 'reserved') return { ok: false, reason: 'not_reserved' };
    if (!input.seatIds.length || new Set(input.seatIds).size !== input.seatIds.length) {
      return { ok: false, reason: 'invalid' };
    }

    const placeholders = input.seatIds.map(() => '?').join(',');
    const seats = db
      .prepare(
        `SELECT id, ticket_category_id, status
         FROM seats
         WHERE event_id = ? AND id IN (${placeholders})`
      )
      .all(input.eventId, ...input.seatIds) as Array<{
      id: number;
      ticket_category_id: number;
      status: SeatStatus;
    }>;

    if (seats.length !== input.seatIds.length) {
      return { ok: false, reason: 'invalid' };
    }

    if (seats.some((seat) => seat.status !== 'available' && seat.status !== 'accessible')) {
      return { ok: false, reason: 'unavailable' };
    }

    const expiresAt = new Date(new Date(input.nowUtcIso).getTime() + HOLD_DURATION_MS).toISOString();
    const holdInsert = db
      .prepare(
        `INSERT INTO seat_holds (user_id, event_id, status, expires_at)
         VALUES (?, ?, 'active', ?)`
      )
      .run(input.userId, input.eventId, expiresAt);
    const holdId = Number(holdInsert.lastInsertRowid);

    const categoryCounts = new Map<number, number>();
    for (const seat of seats) {
      db.prepare(`UPDATE seats SET status = 'held' WHERE id = ? AND status IN ('available', 'accessible')`).run(
        seat.id
      );
      db.prepare(
        `INSERT INTO seat_hold_items (hold_id, seat_id, ticket_category_id) VALUES (?, ?, ?)`
      ).run(holdId, seat.id, seat.ticket_category_id);
      categoryCounts.set(
        seat.ticket_category_id,
        (categoryCounts.get(seat.ticket_category_id) ?? 0) + 1
      );
    }

    for (const [categoryId, count] of categoryCounts) {
      const updated = db
        .prepare(
          `UPDATE ticket_categories
           SET available_count = available_count - ?
           WHERE id = ? AND available_count >= ?`
        )
        .run(count, categoryId, count);
      if (updated.changes === 0) {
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
      },
    };
  });

  try {
    return run.immediate();
  } catch (error) {
    if (error instanceof Error && error.message === 'CATEGORY_UNAVAILABLE') {
      return { ok: false, reason: 'unavailable' };
    }
    throw error;
  }
}

function releaseExpiredHoldsInternal(nowUtcIso: string): number {
  const db = getDatabase();
  const expired = db
    .prepare(
      `SELECT id FROM seat_holds
       WHERE status = 'active' AND expires_at <= ?`
    )
    .all(nowUtcIso) as Array<{ id: number }>;

  let released = 0;
  for (const hold of expired) {
    const items = db
      .prepare(
        `SELECT shi.seat_id, shi.ticket_category_id, s.is_accessible
         FROM seat_hold_items shi
         JOIN seats s ON s.id = shi.seat_id
         WHERE shi.hold_id = ?`
      )
      .all(hold.id) as Array<{
      seat_id: number;
      ticket_category_id: number;
      is_accessible: number;
    }>;

    for (const item of items) {
      const restoreStatus = item.is_accessible ? 'accessible' : 'available';
      db.prepare(`UPDATE seats SET status = ? WHERE id = ? AND status = 'held'`).run(
        restoreStatus,
        item.seat_id
      );
      db.prepare(
        `UPDATE ticket_categories SET available_count = available_count + 1 WHERE id = ?`
      ).run(item.ticket_category_id);
    }

    db.prepare(`UPDATE seat_holds SET status = 'expired' WHERE id = ? AND status = 'active'`).run(
      hold.id
    );
    released += 1;
  }
  return released;
}

export function releaseExpiredHolds(nowUtcIso: string): number {
  const db = getDatabase();
  const run = db.transaction(() => releaseExpiredHoldsInternal(nowUtcIso));
  return run.immediate();
}

export function releaseHoldForUser(input: {
  holdId: number;
  userId: number;
  nowUtcIso: string;
}): { ok: true } | { ok: false; reason: 'not_found' | 'forbidden' | 'not_active' } {
  const db = getDatabase();
  const run = db.transaction(() => {
    releaseExpiredHolds(input.nowUtcIso);
    const hold = db
      .prepare(`SELECT id, user_id, status FROM seat_holds WHERE id = ?`)
      .get(input.holdId) as { id: number; user_id: number; status: string } | undefined;
    if (!hold) return { ok: false as const, reason: 'not_found' as const };
    if (hold.user_id !== input.userId) return { ok: false as const, reason: 'forbidden' as const };
    if (hold.status !== 'active') return { ok: false as const, reason: 'not_active' as const };

    const items = db
      .prepare(
        `SELECT shi.seat_id, shi.ticket_category_id, s.is_accessible
         FROM seat_hold_items shi
         JOIN seats s ON s.id = shi.seat_id
         WHERE shi.hold_id = ?`
      )
      .all(hold.id) as Array<{
      seat_id: number;
      ticket_category_id: number;
      is_accessible: number;
    }>;

    for (const item of items) {
      const restoreStatus = item.is_accessible ? 'accessible' : 'available';
      db.prepare(`UPDATE seats SET status = ? WHERE id = ? AND status = 'held'`).run(
        restoreStatus,
        item.seat_id
      );
      db.prepare(
        `UPDATE ticket_categories SET available_count = available_count + 1 WHERE id = ?`
      ).run(item.ticket_category_id);
    }

    db.prepare(`UPDATE seat_holds SET status = 'released' WHERE id = ?`).run(hold.id);
    return { ok: true as const };
  });
  return run.immediate();
}
