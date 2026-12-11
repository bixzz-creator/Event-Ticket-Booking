import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../services/api';
import { bookEventTicketsApi } from '../services/bookingsApi';
import { BookingRecord } from '../types/booking';
import { EventItem } from '../types/event';
import { formatEventDate } from '../utils/dateFormat';
import { getEventMedia } from '../utils/eventMedia';
import { EventImage } from './EventImage';

interface BookingModalProps {
  event: EventItem;
  onClose: () => void;
  onBookingSuccess: () => Promise<void> | void;
}

function validateTicketQuantity(
  rawValue: string,
  availableSeats: number
): { valid: true; count: number } | { valid: false; error: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a positive whole number of tickets (at least 1).' };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, error: 'Ticket quantity must be a positive whole number (at least 1).' };
  }

  if (!Number.isInteger(parsed)) {
    return { valid: false, error: 'Ticket quantity must be a whole number.' };
  }

  if (parsed > availableSeats) {
    return {
      valid: false,
      error: `Ticket quantity cannot exceed the ${availableSeats} available seats.`,
    };
  }

  return { valid: true, count: parsed };
}

export function BookingModal({ event, onClose, onBookingSuccess }: BookingModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const navigate = useNavigate();
  const isSubmittingRef = useRef(false);

  const [quantityInput, setQuantityInput] = useState('1');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);

  const media = getEventMedia(event.category);
  const parsedQuantity = Number(quantityInput);
  const effectiveQuantity =
    Number.isFinite(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : 0;
  const totalPrice = effectiveQuantity * event.ticketPrice;

  const canDecrease = !isSubmitting && Number.isInteger(parsedQuantity) && parsedQuantity > 1;
  const canIncrease =
    !isSubmitting &&
    Number.isInteger(parsedQuantity) &&
    parsedQuantity >= 1 &&
    parsedQuantity < event.availableSeats;

  useEffect(() => {
    function handleKeyDown(keyboardEvent: KeyboardEvent) {
      if (keyboardEvent.key === 'Escape' && !isSubmittingRef.current) {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  function handleDecrease() {
    if (!canDecrease) {
      return;
    }
    setErrorMessage('');
    setQuantityInput(String(parsedQuantity - 1));
  }

  function handleIncrease() {
    if (!canIncrease) {
      return;
    }
    setErrorMessage('');
    setQuantityInput(String(parsedQuantity + 1));
  }

  function handleQuantityChange(nextValue: string) {
    setErrorMessage('');
    setQuantityInput(nextValue);
  }

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();

    if (isSubmittingRef.current) {
      return;
    }

    const validation = validateTicketQuantity(quantityInput, event.availableSeats);
    if (!validation.valid) {
      setErrorMessage(validation.error);
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);
    isSubmittingRef.current = true;

    try {
      const response = await bookEventTicketsApi(event.id, validation.count);
      setConfirmedBooking(response.booking);
      await onBookingSuccess();
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Unable to complete booking. Please try again.'));
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  function handleViewBookings() {
    onClose();
    navigate('/bookings');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onClick={(clickEvent) => {
        if (clickEvent.target === clickEvent.currentTarget && !isSubmittingRef.current) {
          onClose();
        }
      }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#0c0c11] text-zinc-100 shadow-2xl shadow-black/80"
      >
        <div className="relative h-44 w-full overflow-hidden bg-zinc-950">
          <EventImage
            src={media.imageUrl}
            alt={event.name}
            fallbackGradient={media.fallbackGradient}
            eager
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0c0c11] via-[#0c0c11]/60 to-black/30" />

          <div className="absolute left-4 top-4 flex items-center gap-2">
            <span className="rounded-full border border-orange-500/40 bg-black/75 px-3 py-1 text-xs font-bold uppercase tracking-wider text-orange-300 backdrop-blur-sm">
              {event.category}
            </span>
            <span className="rounded-md border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-zinc-300 backdrop-blur-sm">
              {event.eventCode}
            </span>
          </div>

          <button
            type="button"
            aria-label="Dismiss dialog"
            disabled={isSubmitting}
            onClick={onClose}
            className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/70 text-zinc-200 backdrop-blur-sm transition-colors hover:border-orange-500/60 hover:text-orange-400 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="absolute bottom-3 left-5 right-5">
            <h2
              id="booking-modal-title"
              className="font-display text-3xl leading-none tracking-wide text-white sm:text-4xl"
            >
              {event.name}
            </h2>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {confirmedBooking ? (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              className="space-y-6 py-2 text-center"
            >
              <motion.div
                initial={prefersReducedMotion ? false : { scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 shadow-lg shadow-emerald-500/10"
              >
                <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
              </motion.div>

              <div>
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-400">
                  Booking #{confirmedBooking.id}
                </p>
                <h3 className="font-display mt-1 text-4xl tracking-wider text-white">
                  Booking Confirmed
                </h3>
                <p className="mt-2 text-sm text-zinc-300">
                  Your seats for <span className="font-semibold text-white">{event.name}</span> are
                  reserved.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#08080c] p-4 text-left text-sm">
                <div>
                  <p className="text-xs uppercase tracking-wider text-zinc-500">Tickets Booked</p>
                  <p className="mt-1 font-bold text-white">
                    {confirmedBooking.ticketCount}{' '}
                    {confirmedBooking.ticketCount === 1 ? 'Ticket' : 'Tickets'}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-zinc-500">Total Paid</p>
                  <p className="mt-1 font-bold text-orange-400">
                    ${confirmedBooking.totalPrice.toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-white/10 cursor-pointer"
                >
                  Done
                </button>
                <button
                  type="button"
                  onClick={handleViewBookings}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-6 py-2.5 text-sm font-bold text-black shadow-lg shadow-orange-500/25 transition-all hover:bg-orange-400 cursor-pointer"
                >
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                  View My Bookings
                </button>
              </div>
            </motion.div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <dl className="grid grid-cols-1 gap-2.5 rounded-xl border border-white/10 bg-[#08080c] p-4 text-sm text-zinc-300 sm:grid-cols-2">
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
                  <dd className="truncate">{event.venue}</dd>
                </div>
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
                  <dd>{formatEventDate(event.eventDateTime)}</dd>
                </div>
                <div className="flex items-center gap-2.5">
                  <Ticket className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
                  <dd>${event.ticketPrice.toFixed(2)} per ticket</dd>
                </div>
                <div className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
                  <dd>{event.availableSeats} seats left</dd>
                </div>
              </dl>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#08080c] p-4 sm:flex-row sm:items-center">
                <div>
                  <label
                    htmlFor="booking-ticket-quantity"
                    className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
                  >
                    Ticket Quantity
                  </label>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Max {event.availableSeats} available
                  </p>
                </div>

                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={!canDecrease}
                    onClick={handleDecrease}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-200 transition-colors hover:border-orange-500/60 hover:text-orange-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <input
                    id="booking-ticket-quantity"
                    type="number"
                    min="1"
                    max={event.availableSeats}
                    step="any"
                    value={quantityInput}
                    disabled={isSubmitting}
                    onChange={(e) => handleQuantityChange(e.target.value)}
                    className="h-10 w-20 rounded-xl border border-white/15 bg-[#050507] text-center text-base font-bold text-white focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  />

                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={!canIncrease}
                    onClick={handleIncrease}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-200 transition-colors hover:border-orange-500/60 hover:text-orange-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Total Amount
                  </p>
                  <p
                    data-testid="booking-total-price"
                    className="font-display text-4xl tracking-wide text-orange-400"
                  >
                    ${totalPrice.toFixed(2)}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={onClose}
                    className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-bold text-black shadow-lg shadow-orange-500/25 transition-all hover:bg-orange-400 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Confirming...
                      </>
                    ) : (
                      <>
                        <Ticket className="h-4 w-4" aria-hidden="true" />
                        Confirm Booking
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
