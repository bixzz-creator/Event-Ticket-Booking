/**
 * Event timestamps are stored as UTC ISO-8601 text (same contract as SQLite).
 * Lexicographic comparison is valid for that format.
 */
export function hasEventStarted(eventDateTimeUtcIso: string, nowUtcIso: string): boolean {
  return eventDateTimeUtcIso <= nowUtcIso;
}

/** Normalize Postgres timestamptz / text columns to UTC ISO-8601 strings. */
export function toIsoString(value: string | Date): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value;
}
