import { motion, useReducedMotion } from 'framer-motion';
import { Calendar, MapPin, Ticket, Users } from 'lucide-react';
import { EventItem } from '../types/event';
import { getEventMedia } from '../utils/eventMedia';
import { EventImage } from './EventImage';

interface EventCardProps {
  event: EventItem;
  index: number;
}

const EVENT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function formatEventDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return EVENT_DATE_FORMATTER.format(date);
}

export function EventCard({ event, index }: EventCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const media = getEventMedia(event.category);

  const isStarted = new Date(event.eventDateTime).getTime() <= Date.now();
  const isSoldOut = event.availableSeats <= 0;
  const isBookingDisabled = isStarted || isSoldOut;

  return (
    <motion.article
      data-testid={`event-card-${event.id}`}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.35,
        delay: prefersReducedMotion ? 0 : Math.min(index * 0.05, 0.3),
        ease: 'easeOut',
      }}
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d12] shadow-xl shadow-black/40 transition-colors hover:border-orange-500/40"
    >
      <div className="relative h-52 w-full overflow-hidden bg-zinc-950">
        <EventImage
          src={media.imageUrl}
          alt={event.name}
          fallbackGradient={media.fallbackGradient}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d0d12] via-black/25 to-transparent" />

        <div className="absolute left-3.5 top-3.5 flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-orange-500/40 bg-black/75 px-3 py-1 text-xs font-bold uppercase tracking-wider text-orange-300 backdrop-blur-sm">
            {event.category}
          </span>
          {isStarted ? (
            <span className="rounded-full border border-zinc-500/40 bg-zinc-900/90 px-3 py-1 text-xs font-bold uppercase tracking-wider text-zinc-300 backdrop-blur-sm">
              Event Started
            </span>
          ) : isSoldOut ? (
            <span className="rounded-full border border-rose-500/40 bg-rose-950/90 px-3 py-1 text-xs font-bold uppercase tracking-wider text-rose-300 backdrop-blur-sm">
              Sold Out
            </span>
          ) : null}
        </div>

        <span className="absolute right-3.5 top-3.5 rounded-md border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-zinc-300 backdrop-blur-sm">
          {event.eventCode}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <h3 className="font-display text-3xl leading-none tracking-wide text-white transition-colors group-hover:text-orange-400">
          {event.name}
        </h3>

        <dl className="mt-4 space-y-2.5 text-sm text-zinc-300">
          <div className="flex items-center gap-2.5">
            <MapPin className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
            <dd className="truncate">{event.venue}</dd>
          </div>

          <div className="flex items-center gap-2.5">
            <Calendar className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
            <dd>{formatEventDate(event.eventDateTime)}</dd>
          </div>

          <div className="flex items-center gap-2.5">
            <Users className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
            <dd className={isSoldOut ? 'font-semibold text-rose-400' : 'text-zinc-300'}>
              {isSoldOut ? '0 seats remaining' : `${event.availableSeats} seats left`}
            </dd>
          </div>
        </dl>

        <div className="mt-auto flex items-center justify-between gap-4 border-t border-white/10 pt-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Ticket Price
            </p>
            <p className="text-xl font-extrabold text-white">
              ${event.ticketPrice.toFixed(2)}
            </p>
          </div>

          <button
            type="button"
            disabled={isBookingDisabled}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
              isBookingDisabled
                ? 'border border-white/10 bg-zinc-900 text-zinc-500 cursor-not-allowed'
                : 'bg-orange-500 text-black shadow-lg shadow-orange-500/20 hover:bg-orange-400 cursor-pointer'
            }`}
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            Book Tickets
          </button>
        </div>
      </div>
    </motion.article>
  );
}
