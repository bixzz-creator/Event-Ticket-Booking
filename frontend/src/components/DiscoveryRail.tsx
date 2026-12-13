import { DiscoveryEvent } from '../types/discovery';
import { EventItem } from '../types/event';
import { DisplayHeading } from './DisplayHeading';
import { DiscoveryEventCard } from './DiscoveryEventCard';

interface DiscoveryRailProps {
  title: string;
  highlight?: string;
  events: DiscoveryEvent[];
  wishlistIds: Set<number>;
  onToggleWishlist: (event: DiscoveryEvent) => void;
  onBookClick: (event: EventItem) => void;
}

export function DiscoveryRail({
  title,
  highlight,
  events,
  wishlistIds,
  onToggleWishlist,
  onBookClick,
}: DiscoveryRailProps) {
  if (events.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4" aria-label={title}>
      <DisplayHeading as="h2" size="section" highlight={highlight}>
        {title}
      </DisplayHeading>
      <div className="flex gap-4 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {events.map((event) => (
          <DiscoveryEventCard
            key={`${title}-${event.id}`}
            event={event}
            wishlisted={wishlistIds.has(event.id)}
            onToggleWishlist={onToggleWishlist}
            onBookClick={onBookClick}
          />
        ))}
      </div>
    </section>
  );
}
