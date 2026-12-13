export type SeatStatus = 'available' | 'held' | 'booked' | 'reserved' | 'accessible';
export type SeatingMode = 'ga' | 'reserved';

export interface TicketCategory {
  id: number;
  eventId: number;
  code: string;
  name: string;
  price: number;
  capacity: number;
  availableCount: number;
  sortOrder: number;
}

export interface SeatMapSeat {
  id: number;
  eventId: number;
  ticketCategoryId: number;
  categoryCode: string;
  section: string;
  rowLabel: string;
  seatNumber: string;
  status: SeatStatus;
  isAccessible: boolean;
}

export interface SeatHold {
  id: number;
  userId: number;
  eventId: number;
  status: 'active' | 'converted' | 'expired' | 'released';
  expiresAt: string;
  seatIds: number[];
}

export interface CheckoutPreview {
  eventId: number;
  holdId: number;
  eventName: string;
  venue: string;
  eventDateTime: string;
  seats: Array<{
    seatId: number;
    label: string;
    categoryCode: string;
    categoryName: string;
    unitPrice: number;
  }>;
  subtotal: number;
  discountAmount: number;
  total: number;
  currency: 'INR';
  promoCode: string | null;
  expiresAt: string;
}

export interface DemoPaymentAccount {
  id: string;
  method: string;
  label: string;
  outcome: 'success' | 'failure' | 'cancel';
  hint: string;
}

export interface DemoMethodsResponse {
  notice: string;
  methods: Array<{ id: string; label: string }>;
  accounts: DemoPaymentAccount[];
}
