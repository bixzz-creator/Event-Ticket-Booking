import { getDatabase } from './database';

const SENSITIVE_AUDIT_KEY = /password|token|secret|authorization|cookie|card|cvv|cvc|pan|otp|jwt/i;

export function sanitizeAuditDetails(details: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(details)) {
    if (SENSITIVE_AUDIT_KEY.test(key)) {
      continue;
    }
    if (typeof value === 'string' && /^(bearer\s+)?eyJ[A-Za-z0-9_-]+\./i.test(value.trim())) {
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeAuditDetails(value as Record<string, unknown>);
      continue;
    }
    sanitized[key] = value;
  }
  return sanitized;
}

function parseAuditDetails(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value !== 'string') {
    return {};
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }
  return {};
}

export interface AuditLogRecord {
  id: number;
  adminUserId: number;
  adminEmail: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  details: Record<string, unknown>;
  createdAt: string;
}

interface AuditLogRow {
  id: number;
  admin_user_id: number;
  admin_email: string | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details_json: string;
  created_at: string;
}

function mapAuditLog(row: AuditLogRow): AuditLogRecord {
  const details = parseAuditDetails(row.details_json);
  return {
    id: row.id,
    adminUserId: row.admin_user_id,
    adminEmail: row.admin_email,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    details,
    createdAt: row.created_at,
  };
}

export function writeAuditLog(input: {
  adminUserId: number;
  action: string;
  entityType: string;
  entityId?: number | null;
  details?: Record<string, unknown>;
}): AuditLogRecord {
  const db = getDatabase();
  const result = db
    .prepare(
      `INSERT INTO audit_logs (admin_user_id, action, entity_type, entity_id, details_json)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      input.adminUserId,
      input.action,
      input.entityType,
      input.entityId ?? null,
      JSON.stringify(sanitizeAuditDetails(input.details ?? {}))
    );

  const row = db
    .prepare(
      `SELECT a.id, a.admin_user_id, u.email AS admin_email, a.action, a.entity_type,
              a.entity_id, a.details_json, a.created_at
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.admin_user_id
       WHERE a.id = ?`
    )
    .get(Number(result.lastInsertRowid)) as AuditLogRow;

  return mapAuditLog(row);
}

export function listAuditLogs(limit = 100): AuditLogRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT a.id, a.admin_user_id, u.email AS admin_email, a.action, a.entity_type,
              a.entity_id, a.details_json, a.created_at
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.admin_user_id
       ORDER BY a.id DESC
       LIMIT ?`
    )
    .all(Math.max(1, Math.min(limit, 500))) as AuditLogRow[];
  return rows.map(mapAuditLog);
}
