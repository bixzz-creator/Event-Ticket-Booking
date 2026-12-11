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

export interface CreateBookingPayload {
  tickets: number;
}

export interface CreateBookingResponse {
  booking: BookingRecord;
}
