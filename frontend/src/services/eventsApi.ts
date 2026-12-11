import {
  DeleteEventResponse,
  EventPayload,
  EventResponse,
  EventSearchQuery,
  EventsResponse,
} from '../types/event';
import { apiRequest } from './api';
import { istDateInputToUtcEndIso, istDateInputToUtcStartIso } from '../utils/dateFormat';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function getUpcomingEventsApi(): Promise<EventsResponse> {
  return apiRequest<EventsResponse>('/api/events', {
    method: 'GET',
    auth: true,
  });
}

export function searchEventsApi(query: EventSearchQuery): Promise<EventsResponse> {
  const params = new URLSearchParams();

  const entries: Array<[keyof EventSearchQuery, string | undefined]> = [
    ['name', query.name],
    ['venue', query.venue],
    ['category', query.category],
    ['startDate', query.startDate],
    ['endDate', query.endDate],
    ['minPrice', query.minPrice],
    ['maxPrice', query.maxPrice],
  ];

  for (const [key, value] of entries) {
    const trimmed = value?.trim();
    if (!trimmed) {
      continue;
    }

    if (key === 'startDate' && DATE_ONLY_PATTERN.test(trimmed)) {
      const startIso = istDateInputToUtcStartIso(trimmed);
      params.set(key, startIso || trimmed);
    } else if (key === 'endDate' && DATE_ONLY_PATTERN.test(trimmed)) {
      const endIso = istDateInputToUtcEndIso(trimmed);
      params.set(key, endIso || trimmed);
    } else {
      params.set(key, trimmed);
    }
  }

  const queryString = params.toString();
  const path = queryString ? `/api/events/search?${queryString}` : '/api/events';

  return apiRequest<EventsResponse>(path, {
    method: 'GET',
    auth: true,
  });
}

export function createEventApi(payload: EventPayload): Promise<EventResponse> {
  return apiRequest<EventResponse>('/api/events', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

export function updateEventApi(eventId: number, payload: EventPayload): Promise<EventResponse> {
  return apiRequest<EventResponse>(`/api/events/${eventId}`, {
    method: 'PUT',
    auth: true,
    body: payload,
  });
}

export function deleteEventApi(eventId: number): Promise<DeleteEventResponse> {
  return apiRequest<DeleteEventResponse>(`/api/events/${eventId}`, {
    method: 'DELETE',
    auth: true,
  });
}

export function addEventSeatsApi(eventId: number, seats: number): Promise<EventResponse> {
  return apiRequest<EventResponse>(`/api/events/${eventId}/add-seats`, {
    method: 'POST',
    auth: true,
    body: { seats },
  });
}
