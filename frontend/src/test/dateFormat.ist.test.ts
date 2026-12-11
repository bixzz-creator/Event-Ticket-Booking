import { describe, expect, it } from 'vitest';
import {
  formatEventDate,
  formatEventDateTimeIst,
  hasEventStarted,
  istDateInputToUtcEndIso,
  istDateInputToUtcStartIso,
  istWallClockToUtcIso,
  toDateTimeLocalValue,
  utcIsoToIstDateTimeLocal,
} from '../utils/dateFormat';

describe('IST date and time utilities', () => {
  it('formats UTC instants as IST with a readable suffix', () => {
    // 14:00 UTC = 19:30 IST
    expect(formatEventDateTimeIst('2027-08-20T14:00:00.000Z')).toBe('20 Aug 2027, 7:30 PM IST');
    expect(formatEventDate('2027-08-20T14:00:00.000Z')).toBe('20 Aug 2027, 7:30 PM IST');
  });

  it('converts IST wall-clock datetime-local values to UTC ISO without double shifting', () => {
    expect(istWallClockToUtcIso('2027-08-20T19:30')).toBe('2027-08-20T14:00:00.000Z');
    expect(istWallClockToUtcIso('2027-01-01T00:00')).toBe('2026-12-31T18:30:00.000Z');
    expect(istWallClockToUtcIso('2027-12-31T23:59')).toBe('2027-12-31T18:29:00.000Z');
  });

  it('round-trips UTC ISO through IST datetime-local values for admin edit forms', () => {
    const utc = '2027-08-20T14:00:00.000Z';
    expect(utcIsoToIstDateTimeLocal(utc)).toBe('2027-08-20T19:30');
    expect(toDateTimeLocalValue(utc)).toBe('2027-08-20T19:30');
    expect(istWallClockToUtcIso(toDateTimeLocalValue(utc))).toBe(utc);
  });

  it('builds IST day boundaries for date-range search filters', () => {
    expect(istDateInputToUtcStartIso('2027-07-01')).toBe('2027-06-30T18:30:00.000Z');
    expect(istDateInputToUtcEndIso('2027-07-31')).toBe('2027-07-31T18:29:59.999Z');

    // Midnight rollover: IST 1 Jan 00:00 starts at previous UTC evening
    expect(istDateInputToUtcStartIso('2027-01-01')).toBe('2026-12-31T18:30:00.000Z');
    expect(istDateInputToUtcEndIso('2026-12-31')).toBe('2026-12-31T18:29:59.999Z');
  });

  it('keeps display stable regardless of the host timezone interpretation of Date', () => {
    // Explicit Asia/Kolkata formatting must not depend on local getters.
    const samples = [
      '2027-05-01T00:00:00.000Z',
      '2027-05-01T18:29:59.000Z',
      '2027-05-01T18:30:00.000Z',
    ];

    expect(formatEventDateTimeIst(samples[0])).toBe('1 May 2027, 5:30 AM IST');
    expect(formatEventDateTimeIst(samples[1])).toBe('1 May 2027, 11:59 PM IST');
    expect(formatEventDateTimeIst(samples[2])).toBe('2 May 2027, 12:00 AM IST');
  });

  it('treats past-event booking and cancellation deadlines by UTC instant', () => {
    expect(hasEventStarted('2020-01-01T00:00:00.000Z')).toBe(true);
    expect(hasEventStarted('2099-01-01T00:00:00.000Z')).toBe(false);
    expect(hasEventStarted('not-a-date')).toBe(true);
  });

  it('rejects invalid IST wall-clock and date-only inputs safely', () => {
    expect(istWallClockToUtcIso('')).toBe('');
    expect(istWallClockToUtcIso('not-a-date')).toBe('');
    expect(istDateInputToUtcStartIso('2027-13-40')).toBe('');
    expect(utcIsoToIstDateTimeLocal('garbage')).toBe('');
    expect(formatEventDateTimeIst('garbage')).toBe('garbage');
  });
});
