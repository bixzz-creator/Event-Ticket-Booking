function getPgError(error: unknown): { code?: unknown } | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  return error as { code?: unknown };
}

export function isUniqueConstraintError(error: unknown): boolean {
  return getPgError(error)?.code === '23505';
}

export function isForeignKeyConstraintError(error: unknown): boolean {
  const code = getPgError(error)?.code;
  // 23503: foreign_key_violation (insert/update referencing missing parent)
  // 23001: restrict_violation (delete/update blocked by ON DELETE/UPDATE RESTRICT)
  return code === '23503' || code === '23001';
}
