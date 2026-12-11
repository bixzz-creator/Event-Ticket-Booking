export interface EventItem {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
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
