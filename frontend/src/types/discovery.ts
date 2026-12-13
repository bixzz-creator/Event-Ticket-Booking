export interface DiscoveryEvent {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  city: string | null;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
  coverImageUrl: string | null;
  isFeatured: boolean;
  isSoldOut: boolean;
  isLimitedAvailability: boolean;
  isFree: boolean;
  seatingMode?: 'ga' | 'reserved';
}

export interface DiscoveryFeeds {
  featured: DiscoveryEvent[];
  trending: DiscoveryEvent[];
  popular: DiscoveryEvent[];
  upcoming: DiscoveryEvent[];
  recommended: DiscoveryEvent[];
  free: DiscoveryEvent[];
}

export type DiscoverySort =
  | 'price_asc'
  | 'price_desc'
  | 'date_asc'
  | 'date_desc'
  | 'popularity';

export interface BrowseQuery {
  city?: string;
  category?: string;
  q?: string;
  minPrice?: string;
  maxPrice?: string;
  sort?: DiscoverySort;
  page?: number;
  pageSize?: number;
}

export interface BrowseResponse {
  items: DiscoveryEvent[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

export interface SearchHistoryItem {
  id: number;
  query: string;
  searchedAt: string;
}
