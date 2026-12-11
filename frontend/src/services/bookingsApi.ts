import {
  CancelBookingResponse,
  CreateBookingResponse,
  MyBookingsResponse,
} from '../types/booking';
import { apiRequest } from './api';

export function bookEventTicketsApi(
  eventId: number,
  tickets: number
): Promise<CreateBookingResponse> {
  return apiRequest<CreateBookingResponse>(`/api/events/${eventId}/book`, {
    method: 'POST',
    auth: true,
    body: { tickets },
  });
}

export function getMyBookingsApi(): Promise<MyBookingsResponse> {
  return apiRequest<MyBookingsResponse>('/api/bookings/me', {
    method: 'GET',
    auth: true,
  });
}

export function cancelBookingApi(bookingId: number): Promise<CancelBookingResponse> {
  return apiRequest<CancelBookingResponse>(`/api/bookings/${bookingId}/cancel`, {
    method: 'POST',
    auth: true,
  });
}
