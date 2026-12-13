import { apiRequest } from './api';
import {
  CheckoutPreview,
  DemoMethodsResponse,
  SeatHold,
  SeatMapSeat,
  SeatingMode,
  TicketCategory,
} from '../types/seating';
import { CreateBookingResponse } from '../types/booking';

export function getEventSeatsApi(eventId: number): Promise<{
  seatingMode: SeatingMode;
  seats: SeatMapSeat[];
}> {
  return apiRequest(`/api/events/${eventId}/seats`, { method: 'GET', auth: true });
}

export function getEventCategoriesApi(eventId: number): Promise<{ categories: TicketCategory[] }> {
  return apiRequest(`/api/events/${eventId}/categories`, { method: 'GET', auth: true });
}

export function createSeatHoldApi(
  eventId: number,
  seatIds: number[]
): Promise<{ hold: SeatHold }> {
  return apiRequest(`/api/events/${eventId}/holds`, {
    method: 'POST',
    auth: true,
    body: { seatIds },
  });
}

export function upsertEventSeatingApi(
  eventId: number,
  payload: {
    seatingMode: SeatingMode;
    categories: Array<{
      code: string;
      name: string;
      price: number;
      capacity: number;
      sortOrder?: number;
    }>;
    seats: Array<{
      categoryCode: string;
      section: string;
      rowLabel: string;
      seatNumber: string;
      status?: string;
      isAccessible?: boolean;
    }>;
  }
): Promise<{ seatingMode: SeatingMode; seatCount: number }> {
  return apiRequest(`/api/events/${eventId}/seating`, {
    method: 'PUT',
    auth: true,
    body: payload,
  });
}

export function getDemoMethodsApi(): Promise<DemoMethodsResponse> {
  return apiRequest('/api/checkout/demo-methods', { method: 'GET', auth: true });
}

export function previewCheckoutApi(input: {
  eventId: number;
  holdId?: number;
  quantity?: number;
  promoCode?: string;
}): Promise<CheckoutPreview> {
  return apiRequest('/api/checkout/preview', {
    method: 'POST',
    auth: true,
    body: input,
  });
}

export function payCheckoutApi(input: {
  eventId: number;
  holdId?: number;
  quantity?: number;
  promoCode?: string;
  method: string;
  demoAccountId: string;
  idempotencyKey: string;
}): Promise<
  CreateBookingResponse & {
    payment: {
      id: number;
      status: string;
      method: string;
      amount: number;
      currency: string;
      transactionRef: string;
      idempotencyKey: string;
    };
    notice: string;
  }
> {
  return apiRequest('/api/checkout/pay', {
    method: 'POST',
    auth: true,
    body: input,
  });
}
