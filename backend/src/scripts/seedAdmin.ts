import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { closeDatabase, getDatabase } from '../db/database';
import { createAdminUser, findUserByEmail } from '../db/userRepository';

dotenv.config();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_SALT_ROUNDS = 10;

async function seedAdmin(): Promise<void> {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    console.error(
      'Missing required environment variables: ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD must be set.'
    );
    process.exitCode = 1;
    return;
  }

  if (!EMAIL_REGEX.test(email)) {
    console.error('ADMIN_EMAIL must be a valid email address.');
    process.exitCode = 1;
    return;
  }

  if (password.length < 8) {
    console.error('ADMIN_PASSWORD must be at least 8 characters long.');
    process.exitCode = 1;
    return;
  }

  try {
    getDatabase();

    const existing = findUserByEmail(email);
    if (existing) {
      if (existing.role === 'admin') {
        console.log(`Admin account already exists for ${email}. No changes made.`);
      } else {
        console.log(
          `An account with email ${email} already exists with role "${existing.role}". Skipping duplicate creation.`
        );
      }
      return;
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const admin = createAdminUser({ name, email, passwordHash });
    console.log(`Created admin account (id: ${admin.id}, email: ${admin.email}).`);
  } finally {
    closeDatabase();
  }
}

void seedAdmin();
