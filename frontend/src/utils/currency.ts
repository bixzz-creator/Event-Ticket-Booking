/**
 * Centralized Indian Rupee (INR) currency formatting for EventHub.
 * Uses Intl.NumberFormat with locale `en-IN` so amounts render as
 * ₹499.00, ₹1,499.00, ₹12,500.00, etc.
 */

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats a numeric amount as Indian Rupees (e.g. ₹1,499.00).
 * Zero is always formatted as ₹0.00 (use `formatTicketPrice` for a Free label).
 */
export function formatInr(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return INR_FORMATTER.format(safeAmount);
}

/**
 * Customer-facing ticket price helper.
 * Free events (exactly 0) render as "Free"; all other amounts use INR formatting.
 */
export function formatTicketPrice(amount: number): string {
  if (Number.isFinite(amount) && amount === 0) {
    return 'Free';
  }
  return formatInr(amount);
}

/**
 * Computes a booking total from unit price × ticket count,
 * rounded to 2 decimal places to match backend snapshot behaviour.
 */
export function calculateBookingTotal(ticketPrice: number, ticketCount: number): number {
  const price = Number.isFinite(ticketPrice) ? ticketPrice : 0;
  const count = Number.isFinite(ticketCount) ? ticketCount : 0;
  return Number((price * count).toFixed(2));
}
