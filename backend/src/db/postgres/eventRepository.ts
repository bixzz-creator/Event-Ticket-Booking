import type { Pool, PoolClient } from 'pg';
import { PostgresNotImplementedError } from './errors';

export type PostgresExecutor = Pool | PoolClient;

export interface EventRecord {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
}

export interface EventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
}

export async function createEvent(_db: PostgresExecutor, _input: EventInput): Promise<EventRecord> {
  throw new PostgresNotImplementedError('event creation');
}

export async function findEventById(
  _db: PostgresExecutor,
  _id: number
): Promise<EventRecord | undefined> {
  throw new PostgresNotImplementedError('find event by id');
}
