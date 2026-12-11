import bcrypt from 'bcrypt';
import { Request, Response } from 'express';
import { createUser, findUserByEmail } from '../db/userRepository';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_SALT_ROUNDS = 10;

interface RegisterRequestBody {
  name?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
}

export async function register(req: Request, res: Response): Promise<void> {
  const { name, email, password, role } = (req.body ?? {}) as RegisterRequestBody;

  if (role !== undefined && role !== 'user') {
    res.status(403).json({ error: 'Users cannot register as admin' });
    return;
  }

  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Name, email, and password are required' });
    return;
  }

  const trimmedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (!trimmedName || !normalizedEmail || !password) {
    res.status(400).json({ error: 'Name, email, and password are required' });
    return;
  }

  if (!EMAIL_REGEX.test(normalizedEmail)) {
    res.status(400).json({ error: 'Invalid email address' });
    return;
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    res.status(400).json({ error: 'Password must be at least 8 characters long' });
    return;
  }

  const existingUser = findUserByEmail(normalizedEmail);
  if (existingUser) {
    res.status(409).json({ error: 'Email is already registered' });
    return;
  }

  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const user = createUser({
      name: trimmedName,
      email: normalizedEmail,
      passwordHash,
    });

    res.status(201).json({ user });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(409).json({ error: 'Email is already registered' });
      return;
    }

    res.status(500).json({ error: 'Failed to register user' });
  }
}
