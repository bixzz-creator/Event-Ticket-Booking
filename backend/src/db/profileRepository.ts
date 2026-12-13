import { getDatabase } from './database';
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
    email: row.email,
    role: row.role,
    preferredCity: row.preferred_city ?? null,
    favoriteCategories: parseFavoriteCategories(row.favorite_categories),
  };
}

export function getUserProfile(userId: number): UserProfile | undefined {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT id, name, email, role, preferred_city, favorite_categories
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: number;
        name: string;
        email: string;
        role: UserRole;
        preferred_city: string | null;
        favorite_categories: string | null;
      }
    | undefined;

  return row ? mapProfile(row) : undefined;
}

export function updateUserProfile(
  userId: number,
  input: {
    name: string;
    preferredCity: string | null;
    favoriteCategories: string[];
  }
): UserProfile | undefined {
  const db = getDatabase();
  const result = db
    .prepare(
      `UPDATE users
       SET name = ?, preferred_city = ?, favorite_categories = ?
       WHERE id = ?`
    )
    .run(
      input.name,
      input.preferredCity,
      JSON.stringify(input.favoriteCategories),
      userId
    );

  if (result.changes === 0) {
    return undefined;
  }

  return getUserProfile(userId);
}

export function getUserPasswordHash(userId: number): string | undefined {
  const db = getDatabase();
  const row = db
    .prepare(`SELECT password_hash FROM users WHERE id = ?`)
    .get(userId) as { password_hash: string } | undefined;
  return row?.password_hash;
}

export function updateUserPasswordHash(userId: number, passwordHash: string): boolean {
  const db = getDatabase();
  const result = db
    .prepare(`UPDATE users SET password_hash = ? WHERE id = ?`)
    .run(passwordHash, userId);
  return result.changes > 0;
}
