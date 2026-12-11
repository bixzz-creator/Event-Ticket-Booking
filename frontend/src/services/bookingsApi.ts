import { CreateBookingResponse } from '../types/booking';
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
