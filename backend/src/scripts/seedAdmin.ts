import bcrypt from 'bcrypt';
import { loadEnv } from '../config/loadEnv';
import { closeDatabase, getDatabase } from '../db/database';
import { createPostgresPool } from '../db/postgres/client';
import {
  assertPostgresApiMode,
  assertPostgresProductionMode,
  getConfiguredDatabaseDriver,
  isProductionEnv,
  resolvePostgresApiConnectionString,
} from '../db/postgres/runtime';
import { initializePostgresSchema } from '../db/postgres/schema';
import {
  createAdminUser as createPostgresAdminUser,
  findUserByEmail as findPostgresUserByEmail,
} from '../db/postgres/userRepository';
import { createAdminUser, findUserByEmail } from '../db/userRepository';

loadEnv();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_SALT_ROUNDS = 10;

async function seedAdminSqlite(
  name: string,
  email: string,
  passwordHash: string
): Promise<void> {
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

  const admin = createAdminUser({ name, email, passwordHash });
  console.log(`Created admin account (id: ${admin.id}, email: ${admin.email}).`);
}

async function seedAdminPostgres(
  name: string,
  email: string,
  passwordHash: string
): Promise<void> {
  if (isProductionEnv()) {
    assertPostgresProductionMode();
  } else {
    assertPostgresApiMode();
  }

  const pool = createPostgresPool(resolvePostgresApiConnectionString(), {
    max: 2,
    connectionTimeoutMillis: 20000,
  });

  try {
    await initializePostgresSchema(pool);

    const existing = await findPostgresUserByEmail(pool, email);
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

    const admin = await createPostgresAdminUser(pool, {
      name,
      email,
      passwordHash,
    });
    console.log(`Created admin account (id: ${admin.id}, email: ${admin.email}).`);
  } finally {
    await pool.end();
  }
}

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

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const driver = getConfiguredDatabaseDriver();

  try {
    if (driver === 'postgres') {
      await seedAdminPostgres(name, email, passwordHash);
    } else {
      await seedAdminSqlite(name, email, passwordHash);
    }
  } finally {
    if (driver !== 'postgres') {
      closeDatabase();
    }
  }
}

void seedAdmin().catch((error) => {
  console.error('Failed to seed admin account:', error);
  process.exitCode = 1;
});
