import type { PostgresExecutor } from './types';

export type UserRole = 'user' | 'admin';

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

function mapUser(row: UserRow): PublicUser {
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

  return mapUser(result.rows[0]);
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
  return row ? mapUser(row) : undefined;
}
