import bcrypt from 'bcrypt';
import { Response } from 'express';
import {
  getUserPasswordHash,
  getUserProfile,
  updateUserPasswordHash,
  updateUserProfile,
} from '../db/profileRepository';
import { AuthenticatedRequest } from '../middleware/authMiddleware';

const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_SALT_ROUNDS = 10;

function parseFavoriteCategories(value: unknown): { ok: true; value: string[] } | { ok: false } {
  if (value === undefined) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    return { ok: false };
  }
  return {
    ok: true,
    value: value.map((item) => item.trim()).filter(Boolean),
  };
}

export function getMyProfileHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const profile = getUserProfile(req.user.id);
  if (!profile) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  res.status(200).json({ profile });
}

export function updateMyProfileHandler(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const body = (req.body ?? {}) as {
    name?: unknown;
    preferredCity?: unknown;
    favoriteCategories?: unknown;
  };

  const current = getUserProfile(req.user.id);
  if (!current) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  let name = current.name;
  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) {
      res.status(400).json({ error: 'Name must be a non-empty string' });
      return;
    }
    name = body.name.trim();
  }

  let preferredCity = current.preferredCity;
  if (body.preferredCity !== undefined) {
    if (body.preferredCity === null) {
      preferredCity = null;
    } else if (typeof body.preferredCity === 'string') {
      const trimmed = body.preferredCity.trim();
      preferredCity = trimmed.length > 0 ? trimmed : null;
    } else {
      res.status(400).json({ error: 'preferredCity must be a string or null' });
      return;
    }
  }

  let favoriteCategories = current.favoriteCategories;
  if (body.favoriteCategories !== undefined) {
    const parsed = parseFavoriteCategories(body.favoriteCategories);
    if (!parsed.ok) {
      res.status(400).json({ error: 'favoriteCategories must be an array of strings' });
      return;
    }
    favoriteCategories = parsed.value;
  }

  const profile = updateUserProfile(req.user.id, {
    name,
    preferredCity,
    favoriteCategories,
  });

  if (!profile) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  res.status(200).json({ profile });
}

export async function changeMyPasswordHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const body = (req.body ?? {}) as {
    currentPassword?: unknown;
    newPassword?: unknown;
  };

  if (typeof body.currentPassword !== 'string' || !body.currentPassword) {
    res.status(400).json({ error: 'Current password is required' });
    return;
  }

  if (typeof body.newPassword !== 'string' || !body.newPassword) {
    res.status(400).json({ error: 'New password is required' });
    return;
  }

  if (body.newPassword.length < MIN_PASSWORD_LENGTH) {
    res.status(400).json({ error: 'Password must be at least 8 characters long' });
    return;
  }

  const existingHash = getUserPasswordHash(req.user.id);
  if (!existingHash) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const matches = await bcrypt.compare(body.currentPassword, existingHash);
  if (!matches) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }

  const nextHash = await bcrypt.hash(body.newPassword, BCRYPT_SALT_ROUNDS);
  updateUserPasswordHash(req.user.id, nextHash);

  res.status(200).json({ message: 'Password updated successfully' });
}
