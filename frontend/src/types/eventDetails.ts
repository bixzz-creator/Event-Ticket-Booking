import { DiscoveryEvent } from './discovery';

export interface EventPerformer {
  name: string;
  role?: string;
}

export interface EventFaq {
  question: string;
  answer: string;
}

export interface DetailedEvent extends DiscoveryEvent {
  description: string | null;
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
}

export interface EventDetailsResponse {
  event: DetailedEvent;
  related: DiscoveryEvent[];
  reviews: null;
}
