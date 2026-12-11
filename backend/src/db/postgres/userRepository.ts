import type { PostgresExecutor } from './types';

export type UserRole = 'user' | 'admin';

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface UserRecord extends PublicUser {
  password_hash: string;
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  password_hash?: string;
}

function mapPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: String(row.email),
    role: row.role,
  };
}

export async function createUser(
  db: PostgresExecutor,
  input: { name: string; email: string; passwordHash: string }
): Promise<PublicUser> {
  const result = await db.query<UserRow>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'user')
     RETURNING id, name, email, role`,
    [input.name, input.email, input.passwordHash]
  );

  return mapPublicUser(result.rows[0]);
}

export async function createAdminUser(
  db: PostgresExecutor,
  input: { name: string; email: string; passwordHash: string }
): Promise<PublicUser> {
  const result = await db.query<UserRow>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     RETURNING id, name, email, role`,
    [input.name, input.email, input.passwordHash]
  );

  return mapPublicUser(result.rows[0]);
}

export async function findUserByEmail(
  db: PostgresExecutor,
  email: string
): Promise<PublicUser | undefined> {
  const result = await db.query<UserRow>(
    `SELECT id, name, email, role
     FROM users
     WHERE email = $1`,
    [email]
  );

  const row = result.rows[0];
  return row ? mapPublicUser(row) : undefined;
}

export async function findUserByEmailWithPassword(
  db: PostgresExecutor,
  email: string
): Promise<UserRecord | undefined> {
  const result = await db.query<UserRow>(
    `SELECT id, name, email, role, password_hash
     FROM users
     WHERE email = $1`,
    [email]
  );

  const row = result.rows[0];
  if (!row || typeof row.password_hash !== 'string') {
    return undefined;
  }

  return {
    ...mapPublicUser(row),
    password_hash: row.password_hash,
  };
}

export async function findUserById(
  db: PostgresExecutor,
  id: number
): Promise<PublicUser | undefined> {
  const result = await db.query<UserRow>(
    `SELECT id, name, email, role
     FROM users
     WHERE id = $1`,
    [id]
  );

  const row = result.rows[0];
  return row ? mapPublicUser(row) : undefined;
}
