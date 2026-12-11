import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../services/api';
import { cancelBookingApi } from '../services/bookingsApi';
import { BookingWithEvent } from '../types/booking';
import { formatEventDate } from '../utils/dateFormat';

interface CancelBookingModalProps {
  booking: BookingWithEvent;
  onClose: () => void;
  onCancelSuccess: () => Promise<void> | void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function CancelBookingModal({
  booking,
  onClose,
  onCancelSuccess,
}: CancelBookingModalProps) {
  const prefersReducedMotion = useReducedMotion();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusedRef = useRef<HTMLElement | null>(null);
  const isSubmittingRef = useRef(false);
  const hasCancelledRef = useRef(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshWarning, setRefreshWarning] = useState('');
  const [isCancelled, setIsCancelled] = useState(false);

  useEffect(() => {
    previousFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    dialogRef.current?.focus();

    function handleKeyDown(keyboardEvent: KeyboardEvent) {
      if (keyboardEvent.key === 'Escape') {
        if (!isSubmittingRef.current) {
          keyboardEvent.preventDefault();
          onClose();
        }
        return;
      }

      if (keyboardEvent.key !== 'Tab' || !dialogRef.current) {
        return;
      }

      const focusableElements = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );

      if (focusableElements.length === 0) {
        keyboardEvent.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (keyboardEvent.shiftKey) {
        if (activeElement === firstElement || activeElement === dialogRef.current) {
          keyboardEvent.preventDefault();
          lastElement.focus();
        }
      } else if (activeElement === lastElement) {
        keyboardEvent.preventDefault();
        firstElement.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocusedRef.current?.isConnected) {
        previousFocusedRef.current.focus();
      }
    };
  }, [onClose]);

  async function handleConfirmCancel() {
    if (isSubmittingRef.current || hasCancelledRef.current) {
      return;
    }

    setErrorMessage('');
    setRefreshWarning('');
    setIsSubmitting(true);
    isSubmittingRef.current = true;

    try {
      await cancelBookingApi(booking.id);
      hasCancelledRef.current = true;
      setIsCancelled(true);

      try {
        await onCancelSuccess();
      } catch {
        setRefreshWarning('Booking was cancelled, but the latest list could not be refreshed yet.');
      }
    } catch (error) {
      setErrorMessage(
        getErrorMessage(error, 'Unable to cancel this booking. Please try again.')
      );
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md"
      onClick={(clickEvent) => {
        if (clickEvent.target === clickEvent.currentTarget && !isSubmittingRef.current) {
          onClose();
        }
      }}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-modal-title"
        tabIndex={-1}
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="relative my-auto max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#0c0c11] p-6 text-zinc-100 shadow-2xl shadow-black/80 focus:outline-none"
      >
        <button
          type="button"
          aria-label="Dismiss dialog"
          disabled={isSubmitting}
          onClick={onClose}
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-300 transition-colors hover:border-orange-500/60 hover:text-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-50 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {isCancelled ? (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="space-y-5 py-2 text-center"
          >
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-400">
                Reference #{booking.id}
              </p>
              <h2
                id="cancel-modal-title"
                className="font-display mt-1 text-4xl tracking-wider text-white"
              >
                Booking Cancelled
              </h2>
              <p className="mt-2 text-sm text-zinc-300">
                Your {booking.ticketCount} {booking.ticketCount === 1 ? 'seat' : 'seats'} for{' '}
                <span className="font-semibold text-white">{booking.eventName}</span> have been
                released.
              </p>
            </div>

            {refreshWarning && <p className="text-xs text-amber-300">{refreshWarning}</p>}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-orange-500 px-6 py-2.5 text-sm font-bold text-black shadow-lg shadow-orange-500/20 transition-all hover:bg-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 cursor-pointer"
              >
                Done
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start gap-3.5 pr-8">
              <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-400">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-rose-400">
                  Cancel Reservation
                </p>
                <h2
                  id="cancel-modal-title"
                  className="font-display mt-1 text-3xl tracking-wider text-white"
                >
                  Cancel This Booking?
                </h2>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#08080c] p-4 text-sm text-zinc-300">
              <p className="font-semibold text-white">{booking.eventName}</p>
              <p className="mt-1 text-xs text-zinc-400">
                Ref #{booking.id} · {booking.eventCode} · {booking.venue}
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                {formatEventDate(booking.eventDateTime)} · {booking.ticketCount}{' '}
                {booking.ticketCount === 1 ? 'ticket' : 'tickets'} · $
                {booking.totalPrice.toFixed(2)}
              </p>
            </div>

            <p className="text-sm text-zinc-400">
              Cancelling this booking immediately releases your seats back to the event. Your
              cancelled pass will remain visible in your booking history.
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-50 cursor-pointer"
              >
                Keep Booking
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmCancel}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-500/25 transition-colors hover:bg-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Cancelling...
                  </>
                ) : (
                  'Confirm Cancellation'
                )}
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
