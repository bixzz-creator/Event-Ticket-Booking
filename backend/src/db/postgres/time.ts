/**
 * Event timestamps are stored as UTC ISO-8601 text (same contract as SQLite).
 * Lexicographic comparison is valid for that format.
 */
export function hasEventStarted(eventDateTimeUtcIso: string, nowUtcIso: string): boolean {
  return eventDateTimeUtcIso <= nowUtcIso;
}
