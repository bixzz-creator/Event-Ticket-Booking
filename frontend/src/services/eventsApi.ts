import { EventSearchQuery, EventsResponse } from '../types/event';
import { apiRequest } from './api';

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
    if (trimmed) {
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
