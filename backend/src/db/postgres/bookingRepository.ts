import type { Pool, PoolClient } from 'pg';
import { PostgresNotImplementedError } from './errors';

export type PostgresExecutor = Pool | PoolClient;

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingRecord {
  id: number;
  userId: number;
  eventId: number;
  ticketCount: number;
  totalPrice: number;
  bookingDate: string;
  status: BookingStatus;
}

export type CreateBookingResult =
  | { ok: true; booking: BookingRecord }
  | { ok: false; reason: 'not_found' | 'past_event' | 'insufficient_seats' };

export type CancelBookingResult =
  | { ok: true; booking: BookingRecord }
  | { ok: false; reason: 'not_found' | 'forbidden' | 'already_cancelled' | 'event_started' };

export async function createBookingAtomic(
  _db: PostgresExecutor,
  _input: {
    userId: number;
    eventId: number;
    ticketCount: number;
    nowUtcIso: string;
  }
): Promise<CreateBookingResult> {
  throw new PostgresNotImplementedError('atomic ticket booking');
}

export async function cancelBookingAtomic(
  _db: PostgresExecutor,
  _input: {
    bookingId: number;
    userId: number;
    nowUtcIso: string;
  }
): Promise<CancelBookingResult> {
  throw new PostgresNotImplementedError('atomic booking cancellation');
}
