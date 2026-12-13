export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingRecord {
  id: number;
  userId: number;
  eventId: number;
  ticketCount: number;
  totalPrice: number;
  bookingDate: string;
  status: BookingStatus;
}

export interface BookingRefundSummary {
  status: string;
  amount: number;
}

export interface BookingWithEvent extends BookingRecord {
  eventCode: string;
  eventName: string;
  venue: string;
  category: string;
  eventDateTime: string;
  coverImageUrl?: string | null;
  /** Demo checkout versus the original direct booking API. */
  paymentSource?: 'demo' | 'direct';
  /** Present only when a refund row exists. */
  refund?: BookingRefundSummary | null;
}

export interface CreateBookingPayload {
  tickets: number;
}

export interface CreateBookingResponse {
  booking: BookingRecord;
}

export interface MyBookingsResponse {
  bookings: BookingWithEvent[];
}

export interface CancelBookingResponse {
  booking: BookingRecord;
}
