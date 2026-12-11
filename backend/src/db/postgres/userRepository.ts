import type { Pool, PoolClient } from 'pg';
import { PostgresNotImplementedError } from './errors';

export type PostgresExecutor = Pool | PoolClient;

export type UserRole = 'user' | 'admin';

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export async function createUser(
  _db: PostgresExecutor,
  _input: { name: string; email: string; passwordHash: string }
): Promise<PublicUser> {
  throw new PostgresNotImplementedError('user registration');
}

export async function findUserByEmail(
  _db: PostgresExecutor,
  _email: string
): Promise<PublicUser | undefined> {
  throw new PostgresNotImplementedError('find user by email');
}
