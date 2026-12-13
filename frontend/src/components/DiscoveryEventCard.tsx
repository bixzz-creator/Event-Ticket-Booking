import { Heart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DiscoveryEvent } from '../types/discovery';
import { EventItem } from '../types/event';
import { formatTicketPrice } from '../utils/currency';
import { formatEventDate } from '../utils/dateFormat';
import { getEventMedia } from '../utils/eventMedia';
import { Button } from './Button';
import { EventImage } from './EventImage';

interface DiscoveryEventCardProps {
  event: DiscoveryEvent;
  wishlisted?: boolean;
  onToggleWishlist?: (event: DiscoveryEvent) => void;
  onBookClick?: (event: EventItem) => void;
}

function toEventItem(event: DiscoveryEvent): EventItem {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    eventDateTime: event.eventDateTime,
    ticketPrice: event.ticketPrice,
    availableSeats: event.availableSeats,
    seatingMode: event.seatingMode,
  };
}

export function DiscoveryEventCard({
  event,
  wishlisted = false,
  onToggleWishlist,
  onBookClick,
}: DiscoveryEventCardProps) {
  const media = getEventMedia(event.category);
  const imageSrc = event.coverImageUrl || media.imageUrl;

  return (
    <article
      data-testid={`discovery-card-${event.id}`}
      className="flex min-w-[260px] max-w-[300px] flex-col overflow-hidden rounded-[5px] border-[1.5px] border-[#121316] bg-[#FFFCF7] shadow-[4px_4px_0_#121316]"
    >
      <div className="relative h-40 overflow-hidden border-b-[1.5px] border-[#121316]">
        <EventImage
          src={imageSrc}
          alt={event.name}
          fallbackGradient={media.fallbackGradient}
          className="h-full w-full object-cover"
        />
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {event.isFree && (
            <span className="rounded-[4px] bg-[#0D5C63] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
              Free
            </span>
          )}
          {event.isLimitedAvailability && !event.isSoldOut && (
            <span className="rounded-[4px] bg-[#B45309] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
              Limited
            </span>
          )}
          {event.isSoldOut && (
            <span className="rounded-[4px] bg-[#B91C1C] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
              Sold Out
            </span>
          )}
        </div>
        {onToggleWishlist && (
          <button
            type="button"
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            onClick={() => onToggleWishlist(event)}
            className="absolute right-2 top-2 inline-flex h-9 w-9 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#FFFCF7] text-[#121316] shadow-[2px_2px_0_#121316] transition hover:bg-[#EFEAE0]"
          >
            <Heart
              className={`h-4 w-4 ${wishlisted ? 'fill-[#B91C1C] text-[#B91C1C]' : ''}`}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0D5C63]">
          {event.category}
          {event.city ? ` · ${event.city}` : ''}
        </p>
        <Link
          to={`/events/${event.id}`}
          className="font-hero text-xl uppercase leading-none tracking-tight text-[#121316] hover:text-[#0D5C63]"
        >
          {event.name}
        </Link>
        <p className="text-sm text-[#555861]">{formatEventDate(event.eventDateTime)}</p>
        <p className="text-sm font-semibold text-[#121316]">
          {event.isFree ? 'Free entry' : formatTicketPrice(event.ticketPrice)}
        </p>
        {onBookClick && (
          <Button
            variant="primary"
            className="mt-auto w-full"
            disabled={event.isSoldOut}
            onClick={() => onBookClick(toEventItem(event))}
          >
            {event.isSoldOut ? 'Sold Out' : 'Book Now'}
          </Button>
        )}
      </div>
    </article>
  );
}
