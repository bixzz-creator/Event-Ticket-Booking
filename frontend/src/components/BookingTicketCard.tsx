import { motion, useReducedMotion } from 'framer-motion';
import {
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Share2,
  Ticket,
  XCircle,
} from 'lucide-react';
import { BookingWithEvent } from '../types/booking';
import { formatInr } from '../utils/currency';
import { formatEventDate, hasEventStarted } from '../utils/dateFormat';
import { resolveEventImage } from '../utils/eventMedia';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { EventImage } from './EventImage';
import { TicketQrCode } from './TicketQrCode';
import type { UserTicket } from '../services/ticketsApi';

interface BookingTicketCardProps {
  booking: BookingWithEvent;
  index?: number;
  tickets?: UserTicket[];
  onRequestCancel: (booking: BookingWithEvent) => void;
  onRequestShare?: (booking: BookingWithEvent) => void;
  onRequestSave?: (booking: BookingWithEvent) => void;
  onDownloadDocument?: (ticketRef: string, kind: 'pdf' | 'invoice') => void;
  saveLabel?: string;
  pdfLabel?: string;
  hideCancel?: boolean;
}

export function BookingTicketCard({
  booking,
  index = 0,
  onRequestCancel,
  onRequestShare,
  onRequestSave,
  tickets = [],
  onDownloadDocument,
  saveLabel = 'Save Ticket',
  pdfLabel = 'Ticket PDF',
  hideCancel = false,
}: BookingTicketCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const isConfirmed = booking.status === 'confirmed';
  const eventStarted = hasEventStarted(booking.eventDateTime);
  const canCancel = isConfirmed && !eventStarted && !hideCancel;
  const media = resolveEventImage(booking.category, booking.coverImageUrl);
  const amountLabel = booking.paymentSource === 'demo' ? 'Demo Amount Paid' : 'Booking Total';
  const scannableTickets = isConfirmed
    ? tickets.filter((ticket) => ticket.status === 'valid' || ticket.status === 'checked_in')
    : [];

  const statusBadgeClasses = isConfirmed
    ? 'inline-flex items-center gap-1.5 rounded-[5px] bg-[#0D5C63] px-2.5 py-1 text-xs font-semibold text-[#FFFCF7]'
    : 'inline-flex items-center gap-1.5 rounded-[5px] bg-[#FEF2F2] px-2.5 py-1 text-xs font-semibold text-[#991B1B]';

  return (
    <motion.article
      data-testid={`booking-card-${booking.id}`}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.16), ease: 'easeOut' }}
      className={`group overflow-hidden rounded-lg border-[1.5px] border-[#121316] bg-[#FFFCF7] text-[#121316] shadow-[4px_4px_0_#121316] transition-shadow hover:shadow-[6px_6px_0_#121316] ${
        isConfirmed ? '' : 'opacity-90'
      }`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[200px_1fr_240px]">
        {/* Event Photography Strip */}
        <div className="relative h-44 overflow-hidden border-b-[1.5px] border-[#121316] bg-[#EFEAE0] lg:h-auto lg:min-h-[220px] lg:border-b-0 lg:border-r-[1.5px]">
          <EventImage
            src={media.src}
            alt={booking.eventName}
            fallbackGradient={media.fallbackGradient}
            className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
              !isConfirmed ? 'grayscale-[55%]' : ''
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#121316]/55 via-transparent to-transparent" />
          <span className="absolute left-3 top-3 rounded-[5px] bg-[#FFFCF7] px-2.5 py-1 text-xs font-semibold text-[#121316]">
            {booking.category}
          </span>
        </div>

        {/* Main Warm Paper Ticket Body */}
        <div className="flex flex-col justify-between p-4 sm:p-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span data-testid={`booking-status-${booking.id}`} className={statusBadgeClasses}>
                {isConfirmed ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isConfirmed ? 'Confirmed' : 'Cancelled'}
              </span>

              <span className="rounded-[5px] border border-[#121316]/15 bg-[#F7F3EC] px-2.5 py-1 text-xs font-medium tabular-nums text-[#555861]">
                {booking.eventCode}
              </span>

              {isConfirmed && eventStarted && (
                <span className="rounded-[5px] bg-[#EFEAE0] px-2.5 py-1 text-xs font-medium text-[#555861]">
                  Event Started
                </span>
              )}
            </div>

            <DisplayHeading
              as="h2"
              size="card"
              className="mt-3 text-2xl break-words sm:text-[1.65rem]"
            >
              {booking.eventName}
            </DisplayHeading>

            <dl className="mt-3.5 grid grid-cols-1 gap-2.5 text-sm text-[#555861] sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                <dd className="break-words font-medium text-[#121316]/85">{booking.venue}</dd>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                <dd className="text-[13px]">{formatEventDate(booking.eventDateTime)}</dd>
              </div>
              <div className="flex items-center gap-2">
                <Ticket className="h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                <dd className="text-sm font-medium tabular-nums text-[#121316]">
                  {booking.ticketCount} {booking.ticketCount === 1 ? 'ticket' : 'tickets'}
                </dd>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#555861]" aria-hidden="true" />
                <dd className="text-xs text-[#555861]">
                  Booked {formatEventDate(booking.bookingDate)}
                </dd>
              </div>
            </dl>

            {scannableTickets.length > 0 && (
              <div className="mt-4 space-y-3" data-testid="ticket-qr-list">
                {scannableTickets.map((ticket) => (
                  <div
                    key={ticket.ticketRef}
                    className="flex flex-wrap items-center gap-4 rounded-[5px] border border-[#121316]/12 bg-[#F7F3EC] p-3"
                  >
                    <TicketQrCode value={ticket.qrPayload} />
                    <div className="min-w-0 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#0D5C63]">
                        Signed demo QR
                      </p>
                      <p className="break-all font-mono text-xs text-[#121316]">{ticket.ticketRef}</p>
                      <p className="text-xs text-[#555861]">
                        {ticket.seatLabel ?? 'General admission'} · {ticket.status}
                      </p>
                      {onDownloadDocument && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => onDownloadDocument(ticket.ticketRef, 'pdf')}
                            className="h-9 px-3 text-xs"
                          >
                            {pdfLabel}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => onDownloadDocument(ticket.ticketRef, 'invoice')}
                            className="h-9 px-3 text-xs"
                          >
                            Invoice PDF
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ticket Sharing & Souvenir Actions (Strictly Confirmed Bookings Only) */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#121316]/12 pt-3.5">
            {isConfirmed ? (
              <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
                {onRequestShare && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onRequestShare(booking)}
                    className="h-11 flex-1 px-3.5 text-xs sm:h-10 sm:flex-none"
                  >
                    <Share2 className="h-3.5 w-3.5 text-[#0D5C63]" aria-hidden="true" />
                    Share Ticket
                  </Button>
                )}

                {onRequestSave && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onRequestSave(booking)}
                    className="h-11 flex-1 px-3.5 text-xs sm:h-10 sm:flex-none"
                  >
                    <Download className="h-3.5 w-3.5 text-[#0D5C63]" aria-hidden="true" />
                    {saveLabel}
                  </Button>
                )}
              </div>
            ) : (
              <span className="text-xs text-[#555861]">
                Cancelled bookings cannot be shared as active tickets.
              </span>
            )}

            <span className="text-xs text-[#555861]">
              Digital summary &middot; Reference stub
            </span>
          </div>
        </div>

        {/* Perforated Dark Summary Stub */}
        <div className="relative flex flex-col justify-between border-t-[1.5px] border-dashed border-[#121316] bg-[#121316] p-4 text-[#FFFCF7] sm:p-5 lg:border-l-[1.5px] lg:border-t-0">
          <div className="flex items-start justify-between gap-4 lg:flex-col">
            <div>
              <p className="text-xs text-[#F7F3EC]/60">Booking Reference</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#68C6CE]">#{booking.id}</p>
            </div>

            <div className="text-right lg:text-left">
              <p className="text-xs text-[#F7F3EC]/60">{amountLabel}</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#FFFCF7]">
                {formatInr(booking.totalPrice)}
              </p>
              {booking.refund && (
                <p className="mt-1 text-xs font-semibold text-[#68C6CE]" data-testid="booking-refund">
                  Refund {booking.refund.status} · {formatInr(booking.refund.amount)}
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            {canCancel ? (
              <Button
                variant="danger-solid"
                onClick={() => onRequestCancel(booking)}
                className="h-11 w-full px-4 text-xs"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel Booking
              </Button>
            ) : (
              <p className="rounded-[5px] border border-[#FFFCF7]/18 bg-[#FFFCF7]/8 px-3 py-2.5 text-center text-xs text-[#F7F3EC]/70">
                {!isConfirmed ? 'Cancelled pass' : 'Cancellation closed'}
              </p>
            )}
          </div>
        </div>
      </div>
    </motion.article>
  );
}
