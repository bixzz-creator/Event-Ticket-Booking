import { getDatabase } from './database';

export type UserRole = 'user' | 'admin';

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
}

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
}

export function findUserByEmail(email: string): UserRecord | undefined {
  const db = getDatabase();
  return db
    .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
    .get(email) as UserRecord | undefined;
}

export function findUserById(id: number): PublicUser | undefined {
  const db = getDatabase();
  return db
    .prepare('SELECT id, name, email, role FROM users WHERE id = ?')
    .get(id) as PublicUser | undefined;
}

export function createUser(input: CreateUserInput): PublicUser {
  const db = getDatabase();
  const result = db
    .prepare(`INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'user')`)
    .run(input.name, input.email, input.passwordHash);

  return {
    id: Number(result.lastInsertRowid),
    name: input.name,
    email: input.email,
    role: 'user',
  };
}

export function createAdminUser(input: CreateUserInput): PublicUser {
  const db = getDatabase();
  const result = db
    .prepare(`INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')`)
    .run(input.name, input.email, input.passwordHash);

  return {
    id: Number(result.lastInsertRowid),
    name: input.name,
    email: input.email,
    role: 'admin',
  };
}
