/**
 * Shared surgical redaction for conversation exports.
 * Concrete secret values are loaded from backend/.env at runtime.
 * Local username is taken from the OS home directory name.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(HERE, '..');
const ENV_PATH = path.join(WORKSPACE, 'backend', '.env');

function loadEnvFile(filePath) {
  const values = {};
  if (!fs.existsSync(filePath)) return values;
  const text = fs.readFileSync(filePath, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    values[key] = val;
  }
  return values;
}

function extractNeonPassword(url) {
  if (!url) return null;
  const m = url.match(/:(npg_[A-Za-z0-9]+)@/);
  return m ? m[1] : null;
}

function extractNeonEndpoint(url) {
  if (!url) return null;
  const m = url.match(/@(ep-[a-z0-9-]+(?:-pooler)?)\./i);
  return m ? m[1] : null;
}

export function buildRedactor(env = loadEnvFile(ENV_PATH)) {
  const literals = [];
  const endpoints = new Set();
  const passwords = new Set();

  const jwt = env.JWT_SECRET?.trim();
  if (jwt) literals.push([jwt, '<REDACTED_JWT_SECRET>']);

  const adminPw = env.ADMIN_PASSWORD?.trim();
  if (adminPw) literals.push([adminPw, '<REDACTED_ADMIN_PASSWORD>']);

  for (const key of ['DATABASE_URL', 'DATABASE_URL_POOLED', 'TEST_DATABASE_URL']) {
    const pw = extractNeonPassword(env[key]);
    if (pw) passwords.add(pw);
    const ep = extractNeonEndpoint(env[key]);
    if (ep) endpoints.add(ep);
  }

  const localUser = path.basename(os.homedir());

  return function redact(text) {
    let out = text;

    for (const [raw, replacement] of literals) {
      out = out.split(raw).join(replacement);
    }
    for (const pw of passwords) {
      out = out.split(pw).join('<REDACTED_NEON_PASSWORD>');
    }
    for (const ep of endpoints) {
      out = out.split(ep).join('<REDACTED_NEON_ENDPOINT>');
    }

    // Defense in depth for Neon token shape
    out = out.replace(/npg_[A-Za-z0-9]+/g, '<REDACTED_NEON_PASSWORD>');

    out = out.replace(
      /postgresql:\/\/neondb_owner:<REDACTED_NEON_PASSWORD>@<REDACTED_NEON_ENDPOINT>[^\s"'<>]*/gi,
      'postgresql://<REDACTED_DB_USER>:<REDACTED_NEON_PASSWORD>@<REDACTED_NEON_HOST>/<REDACTED_DB_NAME>'
    );
    out = out.replace(
      /postgresql:\/\/neondb_owner:[^@\s"'<>]+@[^/\s"'<>]+\/[^\s"'<>]*/gi,
      'postgresql://<REDACTED_DB_USER>:<REDACTED_NEON_PASSWORD>@<REDACTED_NEON_HOST>/<REDACTED_DB_NAME>'
    );

    out = out.replace(
      /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
      '<REDACTED_JWT>'
    );

    if (localUser && localUser.length >= 3) {
      const esc = localUser.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const shortName = localUser.length > 8 ? `${localUser.slice(0, 6)}~1` : '';
      out = out.replace(new RegExp(`Users\\\\+${esc}`, 'gi'), 'Users\\<REDACTED_USER>');
      out = out.replace(new RegExp(`Users/+${esc}`, 'gi'), 'Users/<REDACTED_USER>');
      out = out.replace(new RegExp(`c__Users_${esc}_`, 'gi'), 'c__Users_<REDACTED_USER>_');
      out = out.replace(new RegExp(esc, 'gi'), '<REDACTED_USER>');
      if (shortName) {
        const shortEsc = shortName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        out = out.replace(new RegExp(shortEsc, 'gi'), '<REDACTED_USER>');
      }
    }

    out = out.replace(
      /[A-Za-z0-9._%+-]+@(?:myvenue\.in|pmail\.com)/gi,
      '<REDACTED_PERSONAL_EMAIL>'
    );

    // Known personal email from earlier git/transcript context (if still present)
    out = out.replace(
      /[A-Za-z0-9._%+-]+@gmail\.com/gi,
      (match) =>
        /example\.com$/i.test(match) || /eventhub\.local$/i.test(match)
          ? match
          : '<REDACTED_PERSONAL_EMAIL>'
    );

    out = out.replace(/[Dd]:\\+Event Ticket Booking/g, '<WORKSPACE>');
    out = out.replace(/[Dd]:\/+Event Ticket Booking/g, '<WORKSPACE>');

    return out;
  };
}

export function redactText(text) {
  return buildRedactor()(text);
}
