const EVENT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export function formatEventDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return EVENT_DATE_FORMATTER.format(date);
}

/**
 * Returns true if the event timestamp is in the past, equal to now, or invalid.
 * Treating invalid dates as started fails safely for booking and cancellation checks.
 */
export function hasEventStarted(isoString: string): boolean {
  const timestamp = new Date(isoString).getTime();
  return Number.isNaN(timestamp) || timestamp <= Date.now();
}
