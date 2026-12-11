import bcrypt from 'bcrypt';
import { Request, Response } from 'express';
import { createUser, findUserByEmail } from '../db/userRepository';
import { signAuthToken } from '../utils/jwt';
import { isUniqueConstraintError } from '../utils/sqliteErrors';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_SALT_ROUNDS = 10;
const INVALID_CREDENTIALS_ERROR = 'Invalid email or password';

interface RegisterRequestBody {
  name?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
}

interface LoginRequestBody {
  email?: unknown;
  password?: unknown;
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
    if (isUniqueConstraintError(error)) {
      res.status(409).json({ error: 'Email is already registered' });
      return;
    }

    res.status(500).json({ error: 'Failed to register user' });
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = (req.body ?? {}) as LoginRequestBody;

  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const user = findUserByEmail(normalizedEmail);
  if (!user) {
    res.status(401).json({ error: INVALID_CREDENTIALS_ERROR });
    return;
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    res.status(401).json({ error: INVALID_CREDENTIALS_ERROR });
    return;
  }

  try {
    const token = signAuthToken({ userId: user.id, role: user.role });

    res.status(200).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch {
    res.status(500).json({ error: 'Failed to generate authentication token' });
  }
}
