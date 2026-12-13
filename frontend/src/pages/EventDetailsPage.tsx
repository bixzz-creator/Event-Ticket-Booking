import { CalendarPlus, Heart, Share2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookingModal } from '../components/BookingModal';
import { Button } from '../components/Button';
import { DisplayHeading } from '../components/DisplayHeading';
import { EventImage } from '../components/EventImage';
import {
  addWishlistApi,
  downloadEventCalendarApi,
  getEventDetailsApi,
  getWishlistApi,
  removeWishlistApi,
} from '../services/discoveryApi';
import { getEventSeatsApi } from '../services/seatingApi';
import { getErrorMessage } from '../services/api';
import { DetailedEvent } from '../types/eventDetails';
import { EventItem } from '../types/event';
import { formatTicketPrice } from '../utils/currency';
import { formatEventDate } from '../utils/dateFormat';
import { getEventMedia } from '../utils/eventMedia';

function toEventItem(event: DetailedEvent): EventItem {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    eventDateTime: event.eventDateTime,
    ticketPrice: event.ticketPrice,
    availableSeats: event.availableSeats,
  };
}

export function EventDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const eventId = Number(id);
  const [event, setEvent] = useState<DetailedEvent | null>(null);
  const [relatedEvents, setRelatedEvents] = useState<
    Array<{ id: number; name: string; city: string | null; ticketPrice: number }>
  >([]);
  const [wishlisted, setWishlisted] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [shareMessage, setShareMessage] = useState('');

  useEffect(() => {
    if (!Number.isInteger(eventId) || eventId <= 0) {
      setErrorMessage('Invalid event.');
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      setIsLoading(true);
      setErrorMessage('');
      try {
        const [details, wishlist] = await Promise.all([
          getEventDetailsApi(eventId),
          getWishlistApi(),
        ]);
        if (cancelled) return;
        setEvent(details.event);
        setRelatedEvents(
          details.related.map((item) => ({
            id: item.id,
            name: item.name,
            city: item.city,
            ticketPrice: item.ticketPrice,
          }))
        );
        setWishlisted(wishlist.items.some((item) => item.id === eventId));
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(getErrorMessage(error, 'Failed to load event details.'));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const media = useMemo(
    () => (event ? getEventMedia(event.category) : null),
    [event]
  );
  const coverSrc = event?.coverImageUrl || media?.imageUrl || '';

  async function handleToggleWishlist() {
    if (!event) return;
    try {
      if (wishlisted) {
        await removeWishlistApi(event.id);
        setWishlisted(false);
      } else {
        await addWishlistApi(event.id);
        setWishlisted(true);
      }
    } catch {
      // Keep previous state
    }
  }

  async function handleShare() {
    if (!event) return;
    const shareUrl = window.location.href;
    const text = `${event.name} — ${formatEventDate(event.eventDateTime)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: event.name, text, url: shareUrl });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
        setShareMessage('Event link copied');
        window.setTimeout(() => setShareMessage(''), 2500);
      }
    } catch {
      // User cancelled share
    }
  }

  async function handleCalendarDownload() {
    if (!event) return;
    try {
      const blob = await downloadEventCalendarApi(event.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `eventhub-event-${event.id}.ics`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setShareMessage('Could not download calendar file');
      window.setTimeout(() => setShareMessage(''), 2500);
    }
  }

  async function handleBookNow() {
    if (!event || event.isSoldOut) return;
    try {
      const layout = await getEventSeatsApi(event.id);
      if (layout.seatingMode === 'reserved' && layout.seats.length > 0) {
        navigate(`/events/${event.id}/select-seats`);
        return;
      }
    } catch {
      // Fall back to general admission modal
    }
    setBookingOpen(true);
  }

  if (isLoading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-10">
        <div className="h-[48vh] animate-pulse rounded-[5px] bg-[#EFEAE0]" />
        <div className="mt-6 h-10 w-2/3 animate-pulse rounded bg-[#EFEAE0]" />
      </main>
    );
  }

  if (errorMessage || !event) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <DisplayHeading as="h1" size="page" highlight="Missing">
          Event
        </DisplayHeading>
        <p className="mt-3 text-[#555861]">{errorMessage || 'Event not found.'}</p>
        <Link
          to="/events"
          className="btn-eh btn-eh-primary mt-6 inline-flex h-11 items-center px-5 text-sm"
        >
          Back to events
        </Link>
      </main>
    );
  }

  return (
    <main className="bg-[#F7F3EC] text-[#121316]">
      <section className="relative h-[52vh] min-h-[320px] w-full overflow-hidden border-b-[1.5px] border-[#121316]">
        <EventImage
          src={coverSrc}
          alt={event.name}
          fallbackGradient={
            media?.fallbackGradient ?? 'from-[#0D5C63] via-[#121316] to-[#121316]'
          }
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#121316]/80 via-[#121316]/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-[#68C6CE]">
            {event.category}
            {event.city ? ` · ${event.city}` : ''}
          </p>
          <h1 className="font-hero mt-2 text-4xl uppercase leading-none text-[#FFFCF7] sm:text-6xl">
            {event.name}
          </h1>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1.6fr_0.9fr] lg:px-8">
        <div className="space-y-8">
          <section className="space-y-3">
            <DisplayHeading as="h2" size="section" highlight="Story">
              About
            </DisplayHeading>
            <p className="text-base leading-relaxed text-[#555861]">
              {event.description || 'Details coming soon for this EventHub listing.'}
            </p>
          </section>

          {event.galleryImages.length > 0 && (
            <section className="space-y-3">
              <DisplayHeading as="h2" size="section" highlight="Gallery">
                Event
              </DisplayHeading>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {event.galleryImages.map((image) => (
                  <EventImage
                    key={image}
                    src={image}
                    alt={`${event.name} gallery`}
                    fallbackGradient={
                      media?.fallbackGradient ??
                      'from-[#0D5C63] via-[#121316] to-[#121316]'
                    }
                    className="h-36 w-full rounded-[5px] border-[1.5px] border-[#121316] object-cover"
                  />
                ))}
              </div>
            </section>
          )}

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="surface-card p-4">
              <p className="text-xs font-semibold uppercase text-[#0D5C63]">When</p>
              <p className="mt-1 font-semibold">{formatEventDate(event.eventDateTime)}</p>
              {event.durationMinutes ? (
                <p className="mt-1 text-sm text-[#555861]">{event.durationMinutes} minutes</p>
              ) : null}
            </div>
            <div className="surface-card p-4">
              <p className="text-xs font-semibold uppercase text-[#0D5C63]">Where</p>
              <p className="mt-1 font-semibold">{event.venue}</p>
              <p className="mt-1 text-sm text-[#555861]">{event.city}</p>
            </div>
          </section>

          <section className="space-y-2">
            <DisplayHeading as="h2" size="section" highlight="Team">
              Organizer
            </DisplayHeading>
            <p className="font-semibold">{event.organizerName || 'EventHub Partner'}</p>
            <p className="text-sm text-[#555861]">{event.organizerInfo}</p>
          </section>

          {event.performers.length > 0 && (
            <section className="space-y-2">
              <DisplayHeading as="h2" size="section" highlight="Lineup">
                Artists
              </DisplayHeading>
              <ul className="space-y-1 text-sm">
                {event.performers.map((performer) => (
                  <li key={`${performer.name}-${performer.role ?? ''}`}>
                    <span className="font-semibold">{performer.name}</span>
                    {performer.role ? ` — ${performer.role}` : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="grid gap-4 md:grid-cols-2">
            <div className="surface-card p-4">
              <p className="text-xs font-semibold uppercase text-[#0D5C63]">Rules</p>
              <p className="mt-2 text-sm text-[#555861]">{event.rules || 'Standard venue rules apply.'}</p>
            </div>
            <div className="surface-card p-4">
              <p className="text-xs font-semibold uppercase text-[#0D5C63]">Cancellation</p>
              <p className="mt-2 text-sm text-[#555861]">
                {event.cancellationPolicy || 'See booking confirmation for policy details.'}
              </p>
            </div>
            <div className="surface-card p-4">
              <p className="text-xs font-semibold uppercase text-[#0D5C63]">Accessibility</p>
              <p className="mt-2 text-sm text-[#555861]">
                {event.accessibilityInfo || 'Contact the venue for accessibility support.'}
              </p>
            </div>
            <div className="surface-card p-4">
              <p className="text-xs font-semibold uppercase text-[#0D5C63]">Age</p>
              <p className="mt-2 text-sm text-[#555861]">
                {event.ageRestriction || 'Check venue guidance before arrival.'}
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <DisplayHeading as="h2" size="section" highlight="FAQ">
              Event
            </DisplayHeading>
            {event.faqs.length === 0 ? (
              <p className="text-sm text-[#555861]">No FAQs published for this event yet.</p>
            ) : (
              <div className="space-y-3">
                {event.faqs.map((faq) => (
                  <details key={faq.question} className="surface-card p-4">
                    <summary className="cursor-pointer font-semibold">{faq.question}</summary>
                    <p className="mt-2 text-sm text-[#555861]">{faq.answer}</p>
                  </details>
                ))}
              </div>
            )}
          </section>

          {relatedEvents.length > 0 && (
            <section className="space-y-3">
              <DisplayHeading as="h2" size="section" highlight="Nearby">
                Related
              </DisplayHeading>
              <div className="grid gap-3 sm:grid-cols-2">
                {relatedEvents.map((item) => (
                  <Link
                    key={item.id}
                    to={`/events/${item.id}`}
                    className="surface-card block p-4 transition hover:-translate-y-0.5"
                  >
                    <p className="font-hero text-lg uppercase">{item.name}</p>
                    <p className="mt-1 text-sm text-[#555861]">
                      {item.city || 'India'} · {formatTicketPrice(item.ticketPrice)}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="surface-card space-y-4 p-5 shadow-[6px_6px_0_#121316]">
            <p className="text-sm font-semibold text-[#555861]">Ticket price</p>
            <p className="font-hero text-4xl uppercase">
              {event.isFree ? 'Free' : formatTicketPrice(event.ticketPrice)}
            </p>
            <p className="text-sm text-[#555861]">
              {event.isSoldOut
                ? 'Sold out'
                : event.isLimitedAvailability
                  ? `Limited · ${event.availableSeats} seats left`
                  : `${event.availableSeats} seats available`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                className="flex-1"
                disabled={event.isSoldOut}
                onClick={() => void handleBookNow()}
              >
                Book Now
              </Button>
              <Button
                variant="secondary"
                aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                onClick={() => void handleToggleWishlist()}
              >
                <Heart className={`h-4 w-4 ${wishlisted ? 'fill-[#B91C1C] text-[#B91C1C]' : ''}`} />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" aria-label="Share event" onClick={() => void handleShare()}>
                <Share2 className="h-4 w-4" />
                Share event
              </Button>
              <Button
                variant="secondary"
                aria-label="Add to calendar"
                onClick={() => void handleCalendarDownload()}
              >
                <CalendarPlus className="h-4 w-4" />
                Add to calendar
              </Button>
            </div>
            {shareMessage ? <p className="text-xs font-semibold text-[#0D5C63]">{shareMessage}</p> : null}
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t-[1.5px] border-[#121316] bg-[#FFFCF7] p-3 shadow-[0_-4px_0_#121316] md:hidden">
        <Button
          variant="primary"
          className="w-full"
          disabled={event.isSoldOut}
          onClick={() => void handleBookNow()}
        >
          Book Now
        </Button>
      </div>

      {bookingOpen && (
        <BookingModal
          event={toEventItem(event)}
          onClose={() => setBookingOpen(false)}
          onBookingSuccess={async () => undefined}
        />
      )}
    </main>
  );
}
