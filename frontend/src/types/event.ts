export type SeatingMode = 'ga' | 'reserved';

export interface EventItem {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
  /** Present when returned by newer APIs; defaults to general admission. */
  seatingMode?: SeatingMode;
  coverImageUrl?: string | null;
}

export interface EventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
}

export interface EventsResponse {
  events: EventItem[];
}

export interface EventResponse {
  event: EventItem;
}

export interface DeleteEventResponse {
  message: string;
}

export interface EventSearchQuery {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
}
