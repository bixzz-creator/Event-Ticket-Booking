import type { PostgresExecutor } from './types';
import type { UserRole } from './userRepository';

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  preferredCity: string | null;
  favoriteCategories: string[];
}

function parseFavoriteCategories(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function mapProfile(row: {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  preferred_city: string | null;
  favorite_categories: string | null;
}): UserProfile {
  return {
    id: row.id,
    name: row.name,
    email: String(row.email),
    role: row.role,
    preferredCity: row.preferred_city ?? null,
    favoriteCategories: parseFavoriteCategories(row.favorite_categories),
  };
}

export async function getUserProfile(
  db: PostgresExecutor,
  userId: number
): Promise<UserProfile | undefined> {
  const result = await db.query<{
    id: number;
    name: string;
    email: string;
    role: UserRole;
    preferred_city: string | null;
    favorite_categories: string | null;
  }>(
    `SELECT id, name, email, role, preferred_city, favorite_categories
     FROM users WHERE id = $1`,
    [userId]
  );

  const row = result.rows[0];
  return row ? mapProfile(row) : undefined;
}

export async function updateUserProfile(
  db: PostgresExecutor,
  userId: number,
  input: {
    name: string;
    preferredCity: string | null;
    favoriteCategories: string[];
  }
): Promise<UserProfile | undefined> {
  const result = await db.query<{
    id: number;
    name: string;
    email: string;
    role: UserRole;
    preferred_city: string | null;
    favorite_categories: string | null;
  }>(
    `UPDATE users
     SET name = $1, preferred_city = $2, favorite_categories = $3
     WHERE id = $4
     RETURNING id, name, email, role, preferred_city, favorite_categories`,
    [input.name, input.preferredCity, JSON.stringify(input.favoriteCategories), userId]
  );

  const row = result.rows[0];
  return row ? mapProfile(row) : undefined;
}

export async function getUserPasswordHash(
  db: PostgresExecutor,
  userId: number
): Promise<string | undefined> {
  const result = await db.query<{ password_hash: string }>(
    `SELECT password_hash FROM users WHERE id = $1`,
    [userId]
  );
  return result.rows[0]?.password_hash;
}

export async function updateUserPasswordHash(
  db: PostgresExecutor,
  userId: number,
  passwordHash: string
): Promise<boolean> {
  const result = await db.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
    passwordHash,
    userId,
  ]);
  return (result.rowCount ?? 0) > 0;
}
