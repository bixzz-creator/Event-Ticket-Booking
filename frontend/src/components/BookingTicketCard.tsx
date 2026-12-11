import { motion, useReducedMotion } from 'framer-motion';
import { Calendar, Clock, MapPin, Receipt, Ticket, XCircle } from 'lucide-react';
import { BookingWithEvent } from '../types/booking';
import { formatEventDate, hasEventStarted } from '../utils/dateFormat';
import { getEventMedia } from '../utils/eventMedia';
import { EventImage } from './EventImage';

interface BookingTicketCardProps {
  booking: BookingWithEvent;
  index: number;
  onRequestCancel: (booking: BookingWithEvent) => void;
}

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 2, 1, 3, 1, 2];

export function BookingTicketCard({
  booking,
  index,
  onRequestCancel,
}: BookingTicketCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const media = getEventMedia(booking.category);

  const isConfirmed = booking.status === 'confirmed';
  const isEventStarted = hasEventStarted(booking.eventDateTime);
  const canCancel = isConfirmed && !isEventStarted;

  const statusBadgeClass = isConfirmed
    ? 'inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300'
    : 'inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-950/60 px-3 py-1 text-xs font-bold uppercase tracking-wider text-rose-300';

  return (
    <motion.article
      data-testid={`booking-card-${booking.id}`}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.35,
        delay: prefersReducedMotion ? 0 : Math.min(index * 0.06, 0.3),
        ease: 'easeOut',
      }}
      className={`group relative overflow-hidden rounded-2xl border bg-[#0d0d12] shadow-xl shadow-black/40 transition-colors ${
        isConfirmed
          ? 'border-white/10 hover:border-orange-500/40'
          : 'border-white/10 opacity-85'
      }`}
    >
      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr_250px]">
        {/* Photographic Event Strip */}
        <div className="relative h-44 w-full overflow-hidden bg-zinc-950 md:h-auto">
          <EventImage
            src={media.imageUrl}
            alt={booking.eventName}
            fallbackGradient={media.fallbackGradient}
            className={`h-full w-full object-cover transition-transform duration-500 ease-out ${
              isConfirmed ? 'group-hover:scale-105' : 'grayscale opacity-60'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d0d12] via-black/30 to-transparent md:bg-gradient-to-r md:from-transparent md:via-black/25 md:to-[#0d0d12]" />

          <span className="absolute left-3.5 top-3.5 rounded-full border border-orange-500/40 bg-black/75 px-3 py-1 text-xs font-bold uppercase tracking-wider text-orange-300 backdrop-blur-sm">
            {booking.category}
          </span>
        </div>

        {/* Main Digital Pass Body */}
        <div className="flex flex-col justify-between p-5 sm:p-6">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                data-testid={`booking-status-${booking.id}`}
                className={statusBadgeClass}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isConfirmed ? 'bg-emerald-400' : 'bg-rose-400'
                  }`}
                />
                {isConfirmed ? 'Confirmed' : 'Cancelled'}
              </span>

              <span className="rounded-md border border-white/15 bg-black/60 px-2.5 py-1 font-mono text-[11px] font-semibold text-zinc-300">
                {booking.eventCode}
              </span>

              {isConfirmed && isEventStarted && (
                <span className="rounded-full border border-zinc-500/35 bg-zinc-900 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Event Started
                </span>
              )}
            </div>

            <h2 className="font-display mt-3 text-3xl leading-none tracking-wide text-white sm:text-4xl">
              {booking.eventName}
            </h2>

            <dl className="mt-4 grid grid-cols-1 gap-2.5 text-sm text-zinc-300 sm:grid-cols-2">
              <div className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
                <dd className="truncate">{booking.venue}</dd>
              </div>

              <div className="flex items-center gap-2.5">
                <Calendar className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
                <dd>{formatEventDate(booking.eventDateTime)}</dd>
              </div>

              <div className="flex items-center gap-2.5">
                <Ticket className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
                <dd>
                  {booking.ticketCount} {booking.ticketCount === 1 ? 'Ticket' : 'Tickets'}
                </dd>
              </div>

              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
                <dd>Booked {formatEventDate(booking.bookingDate)}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-5 flex items-center gap-2 text-xs text-zinc-500">
            <Receipt className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            <span className="font-mono uppercase tracking-wider">
              Booking Summary · Present Reference at Venue
            </span>
          </div>
        </div>

        {/* Perforated Tear-Off Stub */}
        <div className="relative flex flex-col justify-between border-t border-dashed border-white/15 bg-[#09090d] p-5 sm:p-6 md:border-l md:border-t-0">
          {/* Ticket Notches */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-3 -top-3 hidden h-6 w-6 rounded-full border border-white/10 bg-[#050507] md:block"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-3 -left-3 hidden h-6 w-6 rounded-full border border-white/10 bg-[#050507] md:block"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-3 -top-3 block h-6 w-6 rounded-full border border-white/10 bg-[#050507] md:hidden"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -top-3 block h-6 w-6 rounded-full border border-white/10 bg-[#050507] md:hidden"
          />

          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2 md:flex-col md:gap-1">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
                  Booking Reference
                </p>
                <p className="mt-0.5 font-mono text-base font-bold text-zinc-200">
                  #{booking.id}
                </p>
              </div>

              <div className="text-right md:mt-3 md:text-left">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
                  Total Paid
                </p>
                <p className="font-display text-3xl leading-none tracking-wide text-orange-400">
                  ${booking.totalPrice.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Purely decorative ticket-stub motif (not a scannable admission barcode) */}
            <div aria-hidden="true" className="space-y-1">
              <div className="flex h-7 items-stretch justify-between gap-[3px] rounded-lg border border-white/5 bg-black/50 px-3 py-1.5 opacity-45">
                {BARCODE_WIDTHS.map((width, barIndex) => (
                  <span
                    key={barIndex}
                    className="rounded-xs bg-zinc-500"
                    style={{ width: `${width * 2}px` }}
                  />
                ))}
              </div>
              <p className="text-center font-mono text-[10px] uppercase tracking-widest text-zinc-600">
                Decorative Stub · Non-Scannable
              </p>
            </div>
          </div>

          <div className="mt-5">
            {canCancel ? (
              <button
                type="button"
                onClick={() => onRequestCancel(booking)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-bold text-rose-300 transition-colors hover:border-rose-400 hover:bg-rose-500/20 hover:text-rose-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 cursor-pointer"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Cancel Booking
              </button>
            ) : (
              <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-center text-xs font-medium text-zinc-500">
                {isConfirmed
                  ? 'Event has already started'
                  : 'Pass voided · Seats released'}
              </p>
            )}
          </div>
        </div>
      </div>
    </motion.article>
  );
}
