import { describe, expect, it } from 'vitest';
import { calculateBookingTotal, formatInr, formatTicketPrice } from '../utils/currency';

describe('INR currency formatting', () => {
  it('formats common Indian event prices with en-IN grouping and the rupee symbol', () => {
    expect(formatInr(499)).toBe('₹499.00');
    expect(formatInr(1499)).toBe('₹1,499.00');
    expect(formatInr(12500)).toBe('₹12,500.00');
    expect(formatInr(75.5)).toBe('₹75.50');
  });

  it('formats zero as ₹0.00 via formatInr and Free via formatTicketPrice', () => {
    expect(formatInr(0)).toBe('₹0.00');
    expect(formatTicketPrice(0)).toBe('Free');
    expect(formatTicketPrice(499)).toBe('₹499.00');
  });

  it('never emits a hardcoded dollar symbol', () => {
    const samples = [0, 15, 499, 1499, 12500, 199.99].map(formatInr);
    for (const sample of samples) {
      expect(sample).not.toContain('$');
      expect(sample).toMatch(/^₹/);
    }
  });

  it('calculates booking totals with two-decimal snapshot rounding', () => {
    expect(calculateBookingTotal(499, 1)).toBe(499);
    expect(calculateBookingTotal(499, 3)).toBe(1497);
    expect(calculateBookingTotal(1499, 2)).toBe(2998);
    expect(calculateBookingTotal(22.5, 4)).toBe(90);
    expect(calculateBookingTotal(0, 5)).toBe(0);
  });

  it('matches EventCard / booking UI expectations for realistic Indian demo prices', () => {
    expect(formatTicketPrice(1499)).toBe('₹1,499.00');
    expect(formatTicketPrice(2999)).toBe('₹2,999.00');
    expect(formatTicketPrice(1999)).toBe('₹1,999.00');
    expect(formatTicketPrice(799)).toBe('₹799.00');
    expect(formatTicketPrice(499)).toBe('₹499.00');
    expect(formatTicketPrice(399)).toBe('₹399.00');
    expect(formatTicketPrice(4999)).toBe('₹4,999.00');
    expect(formatTicketPrice(3499)).toBe('₹3,499.00');
    expect(formatTicketPrice(349)).toBe('₹349.00');
    expect(formatTicketPrice(299)).toBe('₹299.00');
    expect(formatInr(75)).toBe('₹75.00');
    expect(calculateBookingTotal(1499, 2)).toBe(2998);
    expect(calculateBookingTotal(799, 3)).toBe(2397);
  });
});
