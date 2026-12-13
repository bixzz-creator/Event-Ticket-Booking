/**
 * Shared async contracts for Phase 1+ commercial features.
 * Assessment SQLite controllers remain sync; new discovery/details logic
 * should target these interfaces so SQLite and PostgreSQL share behavior.
 */

export interface EventFaq {
  question: string;
  answer: string;
}

export interface EventPerformer {
  name: string;
  role?: string;
}

export interface EventMetadata {
  city: string | null;
  description: string | null;
  coverImageUrl: string | null;
  galleryImages: string[];
  organizerName: string | null;
  organizerInfo: string | null;
  performers: EventPerformer[];
  durationMinutes: number | null;
  ageRestriction: string | null;
  rules: string | null;
  cancellationPolicy: string | null;
  accessibilityInfo: string | null;
  faqs: EventFaq[];
  isFeatured: boolean;
}

export interface DiscoveryEventSummary {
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
  seatingMode: 'ga' | 'reserved';
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

export interface EventDiscoveryRepository {
  listFeatured(limit: number, nowUtcIso: string): Promise<DiscoveryEventSummary[]>;
  listTrending(limit: number, nowUtcIso: string): Promise<DiscoveryEventSummary[]>;
  listPopular(limit: number, nowUtcIso: string): Promise<DiscoveryEventSummary[]>;
  listUpcoming(limit: number, nowUtcIso: string): Promise<DiscoveryEventSummary[]>;
}

export interface EventDetailsRepository {
  findDetailedById(id: number): Promise<(DiscoveryEventSummary & EventMetadata) | null>;
  listRelated(eventId: number, limit: number, nowUtcIso: string): Promise<DiscoveryEventSummary[]>;
}
