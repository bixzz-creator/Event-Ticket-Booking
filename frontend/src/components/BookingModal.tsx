import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Calendar,
  Download,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Share2,
  Ticket,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../services/api';
import { bookEventTicketsApi } from '../services/bookingsApi';
import { BookingRecord } from '../types/booking';
import { EventItem } from '../types/event';
import { launchBookingConfetti } from '../utils/celebration';
import {
  isCelebrationSoundMuted,
  playPartyPopperSound,
  primeCelebrationAudio,
  setCelebrationSoundMuted,
  subscribeSoundPreference,
} from '../utils/celebrationSound';
import { calculateBookingTotal, formatInr, formatTicketPrice } from '../utils/currency';
import { formatEventDate } from '../utils/dateFormat';
import { getEventMedia } from '../utils/eventMedia';
import {
  createShareableTicketData,
  createTicketSaveLock,
  describeSaveTicketOutcome,
  renderTicketSouvenirToCanvas,
  saveTicketImage,
  type ShareableTicketData,
} from '../utils/ticketShare';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { EventImage } from './EventImage';
import { ModalDialog } from './ModalDialog';
import { TicketShareModal } from './TicketShareModal';

interface BookingModalProps {
  event: EventItem;
  onClose: () => void;
  onBookingSuccess: () => Promise<void>;
}

function parsePositiveInteger(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < 1) {
    return null;
  }
  return value;
}

export function BookingModal({ event, onClose, onBookingSuccess }: BookingModalProps) {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const isSubmittingRef = useRef(false);
  const hasCelebratedRef = useRef(false);
  const stopConfettiRef = useRef<(() => void) | null>(null);

  const [quantityInput, setQuantityInput] = useState('1');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [refreshWarning, setRefreshWarning] = useState('');
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isCelebrationSoundMuted());
  const [showShareModal, setShowShareModal] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isSavingTicket, setIsSavingTicket] = useState(false);
  const saveLockRef = useRef(createTicketSaveLock());

  const media = getEventMedia(event.category);

  useEffect(() => subscribeSoundPreference(setSoundMuted), []);

  useEffect(() => {
    return () => {
      stopConfettiRef.current?.();
      stopConfettiRef.current = null;
    };
  }, []);

  const parsedQuantity = parsePositiveInteger(quantityInput);
  const effectiveQuantity = parsedQuantity ?? 0;
  const totalPrice = calculateBookingTotal(event.ticketPrice, effectiveQuantity);

  const canDecrease = !isSubmitting && effectiveQuantity > 1;
  const canIncrease =
    !isSubmitting && effectiveQuantity >= 1 && effectiveQuantity < event.availableSeats;

  function handleDecrease() {
    if (!canDecrease) return;
    setErrorMessage('');
    setQuantityInput(String(effectiveQuantity - 1));
  }

  function handleIncrease() {
    if (!canIncrease) return;
    setErrorMessage('');
    setQuantityInput(String(effectiveQuantity + 1));
  }

  function handleQuantityChange(nextValue: string) {
    setErrorMessage('');
    setQuantityInput(nextValue);
  }

  function handleToggleSound() {
    setCelebrationSoundMuted(!soundMuted);
  }

  function validateQuantity(): number | null {
    const qty = parsePositiveInteger(quantityInput);
    if (qty === null) {
      setErrorMessage('Please enter a valid whole number of tickets (at least 1).');
      return null;
    }

    if (qty > event.availableSeats) {
      setErrorMessage(
        `Only ${event.availableSeats} ${event.availableSeats === 1 ? 'seat is' : 'seats are'} available for this event.`
      );
      return null;
    }

    return qty;
  }

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (isSubmittingRef.current) {
      return;
    }

    const qty = validateQuantity();
    if (qty === null) {
      return;
    }

    primeCelebrationAudio();

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const response = await bookEventTicketsApi(event.id, qty);
      setConfirmedBooking(response.booking);

      if (!hasCelebratedRef.current) {
        hasCelebratedRef.current = true;
        try {
          stopConfettiRef.current = launchBookingConfetti();
        } catch {
          // Animation failure must never affect booking confirmation
        }
        try {
          playPartyPopperSound();
        } catch {
          // Audio failure must never affect booking confirmation
        }
      }

      try {
        await onBookingSuccess();
      } catch {
        setRefreshWarning('Booking succeeded, but live seat counts could not be refreshed yet.');
      }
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

  const shareableData: ShareableTicketData | null = confirmedBooking
    ? createShareableTicketData({
        eventName: event.name,
        category: event.category,
        venue: event.venue,
        eventDateTime: event.eventDateTime,
        ticketCount: confirmedBooking.ticketCount,
        bookingId: confirmedBooking.id,
        status: confirmedBooking.status,
        totalPrice: confirmedBooking.totalPrice,
      })
    : null;

  async function handleQuickSavePng() {
    if (!shareableData) return;
    setSaveNotice(null);
    setIsSavingTicket(true);

    const outcome = await saveLockRef.current.run(async () => {
      const dataUrl = await renderTicketSouvenirToCanvas(shareableData, {
        imageUrl: media.imageUrl,
      });
      return saveTicketImage(dataUrl, shareableData);
    });

    setSaveNotice(describeSaveTicketOutcome(outcome).text);
    setIsSavingTicket(false);
  }

  if (showShareModal && shareableData) {
    return (
      <TicketShareModal
        ticketData={shareableData}
        onClose={() => setShowShareModal(false)}
      />
    );
  }

  // Compact confirmation shell (mobile/tablet-first) — avoids oversized stacked chrome that clips in short viewports
  if (confirmedBooking) {
    return (
      <ModalDialog
        labelledBy="booking-modal-title"
        isLockedRef={isSubmittingRef}
        onClose={onClose}
        maxWidthClass="max-w-md"
        panelClassName="p-0"
      >
        <div
          data-testid="booking-confirmation-panel"
          className="flex max-h-[calc(100dvh-1.5rem)] flex-col overflow-hidden sm:max-h-[90dvh]"
        >
          {/* Compact sticky toolbar with clearly visible close */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b-[1.5px] border-[#121316]/12 bg-[#F7F3EC] px-3 py-2.5 sm:px-4">
            <span className="rounded-[5px] bg-[#0D5C63]/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#0D5C63]">
              Booking Confirmed
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="icon"
                onClick={handleToggleSound}
                aria-label={soundMuted ? 'Unmute celebration sound' : 'Mute celebration sound'}
                aria-pressed={soundMuted}
                title={soundMuted ? 'Celebration sound muted' : 'Celebration sound on'}
                className="h-11 w-11"
              >
                {soundMuted ? (
                  <VolumeX className="h-4 w-4 text-[#555861]" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
                )}
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Dismiss dialog"
                onClick={onClose}
                className="h-11 w-11"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3.5 sm:px-5 sm:py-5">
            {/* Animated success mark + Anton YOU'RE IN! */}
            <div className="flex flex-col items-center text-center">
              <motion.div
                initial={prefersReducedMotion ? false : { scale: 0.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                className="inline-flex h-11 w-11 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#0D5C63] text-[#FFFCF7] shadow-[3px_3px_0_#121316] sm:h-12 sm:w-12"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6 sm:h-7 sm:w-7" fill="none">
                  <motion.path
                    d="M5 13l4 4L19 7"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={prefersReducedMotion ? false : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.38, delay: 0.06, ease: 'easeOut' }}
                  />
                </svg>
              </motion.div>

              <motion.h2
                id="booking-modal-title"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.08 }}
                className="font-hero mt-2.5 text-[clamp(1.85rem,8vw,2.65rem)] leading-[0.94] tracking-[-0.02em] text-[#121316]"
              >
                YOU&apos;RE <span className="headline-highlight-teal">IN!</span>
              </motion.h2>
            </div>

            {/* Compact digital ticket: image + meta + stub metrics */}
            <motion.article
              data-testid="confirmed-ticket-reveal"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.28, delay: 0.1, ease: 'easeOut' }}
              className="mt-3.5 overflow-hidden rounded-lg border-[1.5px] border-[#121316] bg-[#FFFCF7] shadow-[4px_4px_0_#121316]"
            >
              <div className="grid grid-cols-[72px_1fr] gap-0 sm:grid-cols-[96px_1fr]">
                <div className="relative min-h-[72px] overflow-hidden border-r-[1.5px] border-[#121316] bg-[#EFEAE0] sm:min-h-[96px]">
                  <EventImage
                    src={media.imageUrl}
                    alt={event.name}
                    fallbackGradient={media.fallbackGradient}
                    eager
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 px-3 py-2.5 sm:px-3.5 sm:py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0D5C63]">
                    {event.category} · {event.eventCode}
                  </p>
                  <p className="heading-card mt-0.5 text-base leading-tight text-[#121316] break-words sm:text-lg">
                    {event.name}
                  </p>
                  <dl className="mt-1.5 space-y-1 text-[11px] text-[#555861] sm:text-xs">
                    <div className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                      <dd className="min-w-0 break-words font-medium text-[#121316]/85">
                        {event.venue}
                      </dd>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <Calendar
                        className="mt-0.5 h-3 w-3 shrink-0 text-[#0D5C63]"
                        aria-hidden="true"
                      />
                      <dd>{formatEventDate(event.eventDateTime)}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-[#FFFCF7]/18 border-t-[1.5px] border-dashed border-[#121316] bg-[#121316] text-[#FFFCF7]">
                <div className="px-2 py-2.5 text-center sm:px-3 sm:py-3">
                  <p className="text-[9px] uppercase tracking-wide text-[#F7F3EC]/55 sm:text-[10px]">
                    Booking ID
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#68C6CE] sm:text-base">
                    #{confirmedBooking.id}
                  </p>
                </div>
                <div className="px-2 py-2.5 text-center sm:px-3 sm:py-3">
                  <p className="text-[9px] uppercase tracking-wide text-[#F7F3EC]/55 sm:text-[10px]">
                    Tickets
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#FFFCF7] sm:text-base">
                    {confirmedBooking.ticketCount}{' '}
                    {confirmedBooking.ticketCount === 1 ? 'seat' : 'seats'}
                  </p>
                </div>
                <div className="px-2 py-2.5 text-center sm:px-3 sm:py-3">
                  <p className="text-[9px] uppercase tracking-wide text-[#F7F3EC]/55 sm:text-[10px]">
                    Total
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#FFFCF7] sm:text-base">
                    {formatInr(confirmedBooking.totalPrice)}
                  </p>
                </div>
              </div>
            </motion.article>

            {saveNotice && (
              <p role="status" className="mt-2.5 text-center text-xs font-medium text-[#0D5C63]">
                {saveNotice}
              </p>
            )}
            {refreshWarning && (
              <p className="mt-2 text-center text-xs font-medium text-[#991B1B]">{refreshWarning}</p>
            )}

            {/* Actions: Share/Save side-by-side; View My Bookings primary full-width */}
            <div className="mt-3.5 space-y-2.5 pb-1">
              <div
                data-testid="booking-confirmation-share-row"
                className="grid grid-cols-2 gap-2 sm:gap-2.5"
              >
                <Button
                  variant="secondary"
                  onClick={() => setShowShareModal(true)}
                  className="h-11 w-full px-2 text-xs sm:px-3 sm:text-sm"
                >
                  <Share2 className="h-3.5 w-3.5 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                  Share Ticket
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleQuickSavePng}
                  disabled={isSavingTicket}
                  className="h-11 w-full px-2 text-xs sm:px-3 sm:text-sm"
                >
                  <Download className="h-3.5 w-3.5 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                  {isSavingTicket ? 'Saving…' : 'Save Ticket'}
                </Button>
              </div>

              <Button
                variant="primary"
                onClick={handleViewBookings}
                className="h-11 w-full text-sm"
              >
                <Ticket className="h-4 w-4" aria-hidden="true" />
                View My Bookings
              </Button>
            </div>
          </div>
        </div>
      </ModalDialog>
    );
  }

  return (
    <ModalDialog
      labelledBy="booking-modal-title"
      isLockedRef={isSubmittingRef}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      panelClassName="p-0"
    >
      {/* Event Header Photography */}
      <div className="relative h-36 w-full overflow-hidden border-b-[1.5px] border-[#121316] bg-[#121316] sm:h-44">
        <EventImage
          src={media.imageUrl}
          alt={event.name}
          fallbackGradient={media.fallbackGradient}
          eager
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#121316]/90 via-[#121316]/30 to-[#121316]/20" />

        <div className="absolute left-3.5 top-3.5 flex flex-wrap items-center gap-1.5 pr-28 sm:left-4 sm:top-4 sm:gap-2">
          <span className="rounded-[5px] bg-[#FFFCF7] px-2.5 py-1 text-xs font-semibold text-[#121316]">
            {event.category}
          </span>
          <span className="rounded-[5px] bg-[#121316]/85 px-2.5 py-1 text-xs font-medium tabular-nums text-[#FFFCF7]">
            {event.eventCode}
          </span>
        </div>

        <div className="absolute right-3.5 top-3.5 flex items-center gap-2 sm:right-4 sm:top-4">
          <Button
            variant="on-dark"
            size="icon"
            onClick={handleToggleSound}
            aria-label={soundMuted ? 'Unmute celebration sound' : 'Mute celebration sound'}
            aria-pressed={soundMuted}
            title={soundMuted ? 'Celebration sound muted' : 'Celebration sound on'}
            className="h-11 w-11"
          >
            {soundMuted ? (
              <VolumeX className="h-4 w-4 text-[#555861]" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
            )}
          </Button>

          <Button
            variant="on-dark"
            size="icon"
            aria-label="Dismiss dialog"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-11 w-11"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="absolute bottom-3 left-4 right-4 sm:bottom-3.5 sm:left-5 sm:right-5">
          <DisplayHeading
            as="h2"
            id="booking-modal-title"
            size="modal"
            tone="light"
            className="break-words"
          >
            {event.name}
          </DisplayHeading>
        </div>
      </div>

      <div className="p-4 sm:p-6">
          <form onSubmit={handleSubmit} noValidate className="space-y-4 sm:space-y-5">
            <dl className="grid grid-cols-1 gap-3 rounded-[5px] border-[1.5px] border-[#121316]/15 bg-[#F7F3EC] p-3.5 text-sm text-[#121316]/85 sm:grid-cols-2 sm:p-4">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                <dd className="break-words font-medium text-[#121316]">{event.venue}</dd>
              </div>
              <div className="flex items-start gap-2.5">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                <dd className="text-[13px] text-[#555861]">
                  {formatEventDate(event.eventDateTime)}
                </dd>
              </div>
              <div className="flex items-center gap-2.5">
                <Ticket className="h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                <dd className="text-sm font-semibold tabular-nums text-[#121316]">
                  {formatTicketPrice(event.ticketPrice)} per ticket
                </dd>
              </div>
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                <dd className="text-sm font-semibold tabular-nums text-[#0D5C63]">
                  {event.availableSeats} seats left
                </dd>
              </div>
            </dl>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[5px] border-[1.5px] border-[#B91C1C] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Touch-Friendly Equal-Height Ticket Quantity Stepper */}
            <div className="flex flex-col justify-between gap-3.5 rounded-[5px] border-[1.5px] border-[#121316]/15 bg-[#F7F3EC] p-3.5 sm:flex-row sm:items-center sm:p-4">
              <div>
                <label
                  htmlFor="booking-ticket-quantity"
                  className="block text-sm font-semibold text-[#121316]"
                >
                  Ticket Quantity
                </label>
                <p className="mt-0.5 text-xs text-[#555861]">
                  Up to {event.availableSeats} available
                </p>
              </div>

              <div className="inline-flex items-center gap-2.5">
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Decrease quantity"
                  disabled={!canDecrease}
                  onClick={handleDecrease}
                  className="h-11 w-11"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </Button>

                <input
                  id="booking-ticket-quantity"
                  type="number"
                  min="1"
                  max={event.availableSeats}
                  step="any"
                  value={quantityInput}
                  disabled={isSubmitting}
                  onChange={(e) => handleQuantityChange(e.target.value)}
                  className="h-11 w-20 rounded-[5px] border-[1.5px] border-[#121316] bg-[#FFFCF7] text-center text-base font-bold tabular-nums text-[#121316] focus:border-[#0D5C63] focus:outline-none focus:ring-2 focus:ring-[#0D5C63]/15"
                />

                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Increase quantity"
                  disabled={!canIncrease}
                  onClick={handleIncrease}
                  className="h-11 w-11"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-4 border-t border-[#121316]/12 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-medium text-[#555861]">Total Amount</p>
                <p
                  data-testid="booking-total-price"
                  className="font-sans text-3xl font-bold tabular-nums text-[#0D5C63]"
                >
                  <motion.span
                    key={totalPrice}
                    initial={prefersReducedMotion ? false : { opacity: 0.65, y: -3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className="inline-block"
                  >
                    {formatInr(totalPrice)}
                  </motion.span>
                </p>
              </div>

              <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
                <Button
                  variant="secondary"
                  disabled={isSubmitting}
                  onClick={onClose}
                  className="w-full sm:w-auto"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto"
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
                </Button>
              </div>
            </div>
          </form>
      </div>
    </ModalDialog>
  );
}
