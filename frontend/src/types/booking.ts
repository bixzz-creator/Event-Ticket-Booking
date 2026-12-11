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

export interface BookingWithEvent extends BookingRecord {
  eventCode: string;
  eventName: string;
  venue: string;
  category: string;
  eventDateTime: string;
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
