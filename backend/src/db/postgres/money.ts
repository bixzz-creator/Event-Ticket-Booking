/**
 * Converts Postgres NUMERIC / JS number values to a finite money number.
 * Booking totals use two-decimal rounding to match API business rules.
 */
export function toMoneyNumber(value: string | number): number {
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount)) {
    throw new Error(`Invalid monetary value: ${String(value)}`);
  }
  return amount;
}

export function calculateBookingTotal(ticketPrice: string | number, ticketCount: number): number {
  return Number((toMoneyNumber(ticketPrice) * ticketCount).toFixed(2));
}
