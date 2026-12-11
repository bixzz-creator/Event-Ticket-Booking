export const EVENTHUB_TIME_ZONE = 'Asia/Kolkata';

const IST_DISPLAY_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: EVENTHUB_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const IST_PARTS_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: EVENTHUB_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const IST_BADGE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: EVENTHUB_TIME_ZONE,
  month: 'short',
  day: '2-digit',
});

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function parseUtcDate(isoString: string): Date | null {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

function getIstParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} | null {
  const parts = IST_PARTS_FORMATTER.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const value = parts.find((part) => part.type === type)?.value;
    return value ? Number(value) : Number.NaN;
  };

  const year = read('year');
  const month = read('month');
  const day = read('day');
  let hour = read('hour');
  const minute = read('minute');

  // en-GB hourCycle may emit 24 for midnight in some engines.
  if (hour === 24) {
    hour = 0;
  }

  if ([year, month, day, hour, minute].some((value) => Number.isNaN(value))) {
    return null;
  }

  return { year, month, day, hour, minute };
}

/**
 * Formats a stored UTC ISO timestamp for all EventHub user-facing surfaces.
 * Always uses Asia/Kolkata and appends an IST label.
 * Example: 20 Aug 2027, 7:30 PM IST
 */
export function formatEventDateTimeIst(isoString: string): string {
  const date = parseUtcDate(isoString);
  if (!date) {
    return isoString;
  }

  const formatted = IST_DISPLAY_FORMATTER.format(date)
    .replace(/\u202f/g, ' ')
    .replace(/,/g, '')
    .trim();

  // en-GB yields "20 Aug 2027, 7:30 pm" (comma placement varies by engine).
  const normalized = formatted
    .replace(/\s+/g, ' ')
    .replace(/\b(am|pm)\b/gi, (match) => match.toUpperCase());

  const withComma = normalized.replace(
    /^(\d{1,2} [A-Za-z]{3} \d{4}) (\d{1,2}:\d{2} (?:AM|PM))$/,
    '$1, $2'
  );

  return `${withComma} IST`;
}

/** Backwards-compatible alias used across existing components. */
export function formatEventDate(isoString: string): string {
  return formatEventDateTimeIst(isoString);
}

export function getIstDateBadgeParts(isoString: string): { month: string; day: string } {
  const date = parseUtcDate(isoString);
  if (!date) {
    return { month: 'Live', day: '--' };
  }

  const parts = IST_BADGE_FORMATTER.formatToParts(date);
  const month = parts.find((part) => part.type === 'month')?.value ?? 'Live';
  const day = parts.find((part) => part.type === 'day')?.value ?? '--';
  return { month, day };
}

/**
 * Returns true if the event timestamp is in the past, equal to now, or invalid.
 * Comparisons use the UTC instant (safe for booking and cancellation deadlines).
 */
export function hasEventStarted(isoString: string): boolean {
  const timestamp = new Date(isoString).getTime();
  return Number.isNaN(timestamp) || timestamp <= Date.now();
}

/**
 * Interprets a `<input type="datetime-local">` value as an IST wall clock
 * and converts it to a UTC ISO string for API storage.
 */
export function istWallClockToUtcIso(datetimeLocal: string): string {
  const trimmed = datetimeLocal.trim();
  const match = DATETIME_LOCAL_PATTERN.exec(trimmed);
  if (!match) {
    return '';
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return '';
  }

  // IST is UTC+05:30 year-round (no DST).
  const utcMillis = Date.UTC(year, month - 1, day, hour, minute) - (5 * 60 + 30) * 60 * 1000;
  const date = new Date(utcMillis);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  // Guard against impossible calendar dates (e.g. Feb 31) that Date.UTC rolls over.
  const verify = getIstParts(date);
  if (
    !verify ||
    verify.year !== year ||
    verify.month !== month ||
    verify.day !== day ||
    verify.hour !== hour ||
    verify.minute !== minute
  ) {
    return '';
  }

  return date.toISOString();
}

/**
 * Converts a stored UTC ISO timestamp into an IST `YYYY-MM-DDTHH:mm` value
 * for `<input type="datetime-local">` edit forms.
 */
export function utcIsoToIstDateTimeLocal(isoString: string): string {
  const date = parseUtcDate(isoString);
  if (!date) {
    return '';
  }

  const parts = getIstParts(date);
  if (!parts) {
    return '';
  }

  const pad = (value: number) => String(value).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

/** Alias kept for existing admin form imports. */
export function toDateTimeLocalValue(isoString: string): string {
  return utcIsoToIstDateTimeLocal(isoString);
}

/**
 * Start of an IST calendar day as UTC ISO (inclusive lower bound for search).
 */
export function istDateInputToUtcStartIso(dateOnly: string): string {
  const trimmed = dateOnly.trim();
  if (!DATE_ONLY_PATTERN.test(trimmed)) {
    return '';
  }
  return istWallClockToUtcIso(`${trimmed}T00:00`);
}

/**
 * End of an IST calendar day as UTC ISO (inclusive upper bound for search).
 */
export function istDateInputToUtcEndIso(dateOnly: string): string {
  const trimmed = dateOnly.trim();
  if (!DATE_ONLY_PATTERN.test(trimmed)) {
    return '';
  }

  const startIso = istWallClockToUtcIso(`${trimmed}T00:00`);
  if (!startIso) {
    return '';
  }

  // 23:59:59.999 IST = start of day + 24h - 1ms
  const endMillis = new Date(startIso).getTime() + 24 * 60 * 60 * 1000 - 1;
  return new Date(endMillis).toISOString();
}
