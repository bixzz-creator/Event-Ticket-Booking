import type { Pool } from 'pg';
import { sanitizeAuditDetails, type AuditLogRecord } from '../auditRepository';
import { toIsoString } from './time';

interface AuditLogRow {
  id: number;
  admin_user_id: number;
  admin_email: string | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details_json: string;
  created_at: Date | string;
}

function mapAuditLog(row: AuditLogRow): AuditLogRecord {
  let details: Record<string, unknown> = {};
  const raw = row.details_json as unknown;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    details = raw as Record<string, unknown>;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        details = parsed as Record<string, unknown>;
      }
    } catch {
      details = {};
    }
  }
  return {
    id: row.id,
    adminUserId: row.admin_user_id,
    adminEmail: row.admin_email,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    details,
    createdAt: toIsoString(row.created_at),
  };
}

export async function writeAuditLog(
  db: Pool,
  input: {
    adminUserId: number;
    action: string;
    entityType: string;
    entityId?: number | null;
    details?: Record<string, unknown>;
  }
): Promise<AuditLogRecord> {
  const insert = await db.query<{ id: number }>(
    `INSERT INTO audit_logs (admin_user_id, action, entity_type, entity_id, details_json)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      input.adminUserId,
      input.action,
      input.entityType,
      input.entityId ?? null,
      JSON.stringify(sanitizeAuditDetails(input.details ?? {})),
    ]
  );

  const result = await db.query<AuditLogRow>(
    `SELECT a.id, a.admin_user_id, u.email AS admin_email, a.action, a.entity_type,
            a.entity_id, a.details_json, a.created_at
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.admin_user_id
     WHERE a.id = $1`,
    [insert.rows[0].id]
  );

  return mapAuditLog(result.rows[0]);
}

export async function listAuditLogs(db: Pool, limit = 100): Promise<AuditLogRecord[]> {
  const result = await db.query<AuditLogRow>(
    `SELECT a.id, a.admin_user_id, u.email AS admin_email, a.action, a.entity_type,
            a.entity_id, a.details_json, a.created_at
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.admin_user_id
     ORDER BY a.id DESC
     LIMIT $1`,
    [Math.max(1, Math.min(limit, 500))]
  );
  return result.rows.map(mapAuditLog);
}
