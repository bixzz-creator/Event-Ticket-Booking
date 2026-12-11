function getSqliteError(error: unknown): { code?: unknown; message?: unknown } | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  return error as { code?: unknown; message?: unknown };
}

export function isUniqueConstraintError(error: unknown): boolean {
  return getSqliteError(error)?.code === 'SQLITE_CONSTRAINT_UNIQUE';
}

export function isForeignKeyConstraintError(error: unknown): boolean {
  const sqliteError = getSqliteError(error);
  if (!sqliteError) {
    return false;
  }
  if (sqliteError.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    return true;
  }
  return (
    sqliteError.code === 'SQLITE_CONSTRAINT_TRIGGER' &&
    typeof sqliteError.message === 'string' &&
    sqliteError.message.includes('FOREIGN KEY')
  );
}
