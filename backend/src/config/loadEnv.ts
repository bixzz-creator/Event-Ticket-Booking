import dotenv from 'dotenv';

/**
 * Loads backend/.env for local development and scripts.
 * quiet: true suppresses dotenv's "injected env" banner without hiding real errors.
 */
export function loadEnv(): dotenv.DotenvConfigOutput {
  return dotenv.config({ quiet: true });
}
