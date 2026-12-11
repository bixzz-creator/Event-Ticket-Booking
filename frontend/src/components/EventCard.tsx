import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Calendar, MapPin, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EventItem } from '../types/event';
import { formatTicketPrice } from '../utils/currency';
import { formatEventDate, hasEventStarted } from '../utils/dateFormat';
import { getEventMedia } from '../utils/eventMedia';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { EventImage } from './EventImage';

interface EventCardProps {
  event: EventItem;
  index?: number;
  onBookClick: (event: EventItem) => void;
}

function getDateBadgeParts(iso: string): { month: string; day: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { month: 'Live', day: '--' };
  }
  return {
    month: date.toLocaleString('en-US', { month: 'short' }),
    day: String(date.getDate()).padStart(2, '0'),
  };
}

export function EventCard({ event, index = 0, onBookClick }: EventCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const started = hasEventStarted(event.eventDateTime);
  const soldOut = event.availableSeats <= 0;
  const isDisabled = started || soldOut;
  const media = getEventMedia(event.category);
  const dateBadge = getDateBadgeParts(event.eventDateTime);

  const prevSeatsRef = useRef(event.availableSeats);
  const [seatPulse, setSeatPulse] = useState(false);

  useEffect(() => {
    if (prevSeatsRef.current !== event.availableSeats) {
      prevSeatsRef.current = event.availableSeats;
      setSeatPulse(true);
      const timer = window.setTimeout(() => setSeatPulse(false), 750);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [event.availableSeats]);

  const buttonLabel = started ? 'Event Started' : soldOut ? 'Sold Out' : 'Book Tickets';

  return (
    <motion.article
      data-testid={`event-card-${event.id}`}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.3,
        delay: Math.min(index * 0.04, 0.2),
        ease: 'easeOut',
      }}
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      className="group flex flex-col overflow-hidden rounded-lg border-[1.5px] border-[#121316] bg-[#FFFCF7] text-[#121316] shadow-[4px_4px_0_#121316] transition-shadow duration-200 hover:shadow-[6px_6px_0_#121316]"
    >
      {/* Full-bleed Event Photograph */}
      <div className="relative h-48 w-full overflow-hidden border-b-[1.5px] border-[#121316] bg-[#EFEAE0] sm:h-52">
        <EventImage
          src={media.imageUrl}
          alt={event.name}
          fallbackGradient={media.fallbackGradient}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121316]/45 via-transparent to-[#121316]/15"
          aria-hidden="true"
        />

        {/* Category Badge & Event Code */}
        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5 pr-16 sm:left-3.5 sm:top-3.5 sm:gap-2">
          <span className="rounded-[5px] bg-[#FFFCF7]/95 px-2.5 py-1 text-xs font-semibold text-[#121316] shadow-xs backdrop-blur-xs">
            {event.category}
          </span>
          <span className="rounded-[5px] bg-[#121316]/85 px-2.5 py-1 text-xs font-medium tabular-nums text-[#FFFCF7] backdrop-blur-xs">
            {event.eventCode}
          </span>
        </div>

        {/* Clean Date Pill */}
        <div
          aria-hidden="true"
          className="absolute right-3 top-3 flex min-w-[46px] flex-col items-center overflow-hidden rounded-[5px] border border-[#121316]/20 bg-[#FFFCF7]/95 shadow-sm backdrop-blur-xs sm:right-3.5 sm:top-3.5"
        >
          <span className="w-full bg-[#0D5C63] px-2 py-0.5 text-center text-[11px] font-semibold text-[#FFFCF7]">
            {dateBadge.month}
          </span>
          <span className="font-sans py-1 text-lg font-bold leading-none tabular-nums text-[#121316]">
            {dateBadge.day}
          </span>
        </div>

        {/* Availability Status Overlay */}
        {started ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#121316]/55 backdrop-blur-[1px]">
            <span className="rounded-[5px] bg-[#FFFCF7] px-3.5 py-1.5 text-xs font-semibold text-[#121316] shadow-sm">
              In Progress
            </span>
          </div>
        ) : soldOut ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#121316]/55 backdrop-blur-[1px]">
            <span className="rounded-[5px] bg-[#B91C1C] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm">
              At Capacity
            </span>
          </div>
        ) : null}
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <DisplayHeading
          as="h3"
          size="card"
          className="break-words transition-colors group-hover:text-[#0D5C63]"
        >
          {event.name}
        </DisplayHeading>

        <dl className="mt-3.5 space-y-2 text-sm text-[#555861]">
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
            <dd className="break-words text-[#121316]/85">{event.venue}</dd>
          </div>
          <div className="flex items-start gap-2.5">
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
            <dd className="text-[13px] text-[#555861]">{formatEventDate(event.eventDateTime)}</dd>
          </div>
          <div className="flex items-center gap-2.5">
            <Users className="h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
            <dd>
              <motion.span
                key={event.availableSeats}
                initial={prefersReducedMotion ? false : { scale: 1.06 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.25 }}
                className={`inline-flex items-center rounded-[5px] px-2 py-0.5 text-xs font-semibold tabular-nums transition-colors ${
                  seatPulse
                    ? 'bg-[#0D5C63] text-[#FFFCF7]'
                    : soldOut
                      ? 'bg-[#FEF2F2] text-[#991B1B]'
                      : event.availableSeats <= 10
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : 'bg-[#0D5C63]/10 text-[#0D5C63]'
                }`}
              >
                {soldOut ? '0 seats left' : `${event.availableSeats} seats left`}
              </motion.span>
            </dd>
          </div>
        </dl>

        {/* Price & Tactile Button Footer — wraps gracefully at 320px */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#121316]/12 pt-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#555861]">Per ticket</p>
            <p className="font-sans text-xl font-bold leading-tight tabular-nums text-[#121316]">
              {formatTicketPrice(event.ticketPrice)}
            </p>
          </div>

          <Button
            variant={isDisabled ? 'secondary' : 'primary'}
            disabled={isDisabled}
            onClick={() => onBookClick(event)}
            className="shrink-0 px-4"
          >
            <span>{buttonLabel}</span>
            {!isDisabled && (
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            )}
          </Button>
        </div>
      </div>
    </motion.article>
  );
}
