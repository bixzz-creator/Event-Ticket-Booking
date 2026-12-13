import {
  BrowseQuery,
  BrowseResponse,
  DiscoveryEvent,
  DiscoveryFeeds,
  SearchHistoryItem,
} from '../types/discovery';
import { EventDetailsResponse } from '../types/eventDetails';
import { apiRequest, getStoredToken, resolveApiUrl } from './api';

export function getDiscoveryFeedsApi(): Promise<DiscoveryFeeds> {
  return apiRequest<DiscoveryFeeds>('/api/discovery/feeds', {
    method: 'GET',
    auth: true,
  });
}

export function getDiscoveryCitiesApi(): Promise<{ cities: string[] }> {
  return apiRequest<{ cities: string[] }>('/api/discovery/cities', {
    method: 'GET',
    auth: true,
  });
}

export function getSearchSuggestionsApi(q: string): Promise<{ suggestions: string[] }> {
  const params = new URLSearchParams({ q });
  return apiRequest<{ suggestions: string[] }>(`/api/discovery/suggestions?${params}`, {
    method: 'GET',
    auth: true,
  });
}

export function browseEventsApi(query: BrowseQuery): Promise<BrowseResponse> {
  const params = new URLSearchParams();
  if (query.city?.trim()) params.set('city', query.city.trim());
  if (query.category?.trim()) params.set('category', query.category.trim());
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.minPrice?.trim()) params.set('minPrice', query.minPrice.trim());
  if (query.maxPrice?.trim()) params.set('maxPrice', query.maxPrice.trim());
  if (query.sort) params.set('sort', query.sort);
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));

  const qs = params.toString();
  return apiRequest<BrowseResponse>(`/api/events/browse${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    auth: true,
  });
}

export function getWishlistApi(): Promise<{ items: DiscoveryEvent[] }> {
  return apiRequest<{ items: DiscoveryEvent[] }>('/api/me/wishlist', {
    method: 'GET',
    auth: true,
  });
}

export function addWishlistApi(eventId: number): Promise<{ eventId: number }> {
  return apiRequest<{ eventId: number }>('/api/me/wishlist', {
    method: 'POST',
    auth: true,
    body: { eventId },
  });
}

export function removeWishlistApi(eventId: number): Promise<{ eventId: number; removed: boolean }> {
  return apiRequest<{ eventId: number; removed: boolean }>(`/api/me/wishlist/${eventId}`, {
    method: 'DELETE',
    auth: true,
  });
}

export function getRecentlyViewedApi(): Promise<{ items: DiscoveryEvent[] }> {
  return apiRequest<{ items: DiscoveryEvent[] }>('/api/me/recently-viewed', {
    method: 'GET',
    auth: true,
  });
}

export function getSearchHistoryApi(): Promise<{ items: SearchHistoryItem[] }> {
  return apiRequest<{ items: SearchHistoryItem[] }>('/api/me/search-history', {
    method: 'GET',
    auth: true,
  });
}

export function addSearchHistoryApi(query: string): Promise<{ item: SearchHistoryItem }> {
  return apiRequest<{ item: SearchHistoryItem }>('/api/me/search-history', {
    method: 'POST',
    auth: true,
    body: { query },
  });
}

export function clearSearchHistoryApi(): Promise<{ cleared: number }> {
  return apiRequest<{ cleared: number }>('/api/me/search-history', {
    method: 'DELETE',
    auth: true,
  });
}

export function getEventDetailsApi(eventId: number): Promise<EventDetailsResponse> {
  return apiRequest<EventDetailsResponse>(`/api/events/${eventId}`, {
    method: 'GET',
    auth: true,
  });
}

export async function downloadEventCalendarApi(eventId: number): Promise<Blob> {
  const headers: Record<string, string> = {};
  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(resolveApiUrl(`/api/events/${eventId}/calendar.ics`), {
    method: 'GET',
    headers,
  });

  if (!response.ok) {
    throw new Error('Failed to download calendar file');
  }

  return response.blob();
}
