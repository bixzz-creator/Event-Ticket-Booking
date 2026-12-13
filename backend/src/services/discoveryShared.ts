import type { DiscoveryEventSummary, PaginatedResult } from './contracts';

export const LIMITED_AVAILABILITY_THRESHOLD = 10;

export type DiscoverySort =
  | 'price_asc'
  | 'price_desc'
  | 'date_asc'
  | 'date_desc'
  | 'popularity';

export interface BrowseFilters {
  city?: string;
  category?: string;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  freeOnly?: boolean;
  sort?: DiscoverySort;
  page?: number;
  pageSize?: number;
}

export interface DiscoveryFeeds {
  featured: DiscoveryEventSummary[];
  trending: DiscoveryEventSummary[];
  popular: DiscoveryEventSummary[];
  upcoming: DiscoveryEventSummary[];
  recommended: DiscoveryEventSummary[];
  free: DiscoveryEventSummary[];
}

export interface DiscoveryEventRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  city: string | null;
  category: string;
  event_date_time: string;
  ticket_price: number | string;
  available_seats: number;
  cover_image_url: string | null;
  is_featured: number | boolean;
  seating_mode?: string | null;
}

export function mapDiscoveryRow(row: DiscoveryEventRow): DiscoveryEventSummary {
  const ticketPrice = Number(row.ticket_price);
  const availableSeats = Number(row.available_seats);
  const isFeatured = row.is_featured === true || row.is_featured === 1;

  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    city: row.city,
    category: row.category,
    eventDateTime: row.event_date_time,
    ticketPrice,
    availableSeats,
    coverImageUrl: row.cover_image_url,
    isFeatured,
    isSoldOut: availableSeats <= 0,
    isLimitedAvailability:
      availableSeats > 0 && availableSeats <= LIMITED_AVAILABILITY_THRESHOLD,
    isFree: ticketPrice === 0,
    seatingMode: row.seating_mode === 'reserved' ? 'reserved' : 'ga',
  };
}

export function buildPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number
): PaginatedResult<T> {
  return {
    items,
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
  };
}

export function normalizeBrowseFilters(raw: BrowseFilters): Required<
  Pick<BrowseFilters, 'sort' | 'page' | 'pageSize'>
> &
  BrowseFilters {
  const page = Math.max(1, Number(raw.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(raw.pageSize) || 12));
  const sort = raw.sort ?? 'date_asc';
  return { ...raw, page, pageSize, sort };
}
