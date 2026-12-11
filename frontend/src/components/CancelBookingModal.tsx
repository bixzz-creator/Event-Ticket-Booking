import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { getErrorMessage } from '../services/api';
import { cancelBookingApi } from '../services/bookingsApi';
import { BookingWithEvent } from '../types/booking';
import { formatInr } from '../utils/currency';
import { formatEventDate } from '../utils/dateFormat';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { ModalDialog } from './ModalDialog';

interface CancelBookingModalProps {
  booking: BookingWithEvent;
  onClose: () => void;
  onCancelSuccess: () => Promise<void>;
}

export function CancelBookingModal({
  booking,
  onClose,
  onCancelSuccess,
}: CancelBookingModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const isSubmittingRef = useRef(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isCancelled, setIsCancelled] = useState(false);
  const [refreshWarning, setRefreshWarning] = useState('');

  async function handleConfirmCancel() {
    if (isSubmittingRef.current) {
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setErrorMessage('');

    try {
      await cancelBookingApi(booking.id);
      setIsCancelled(true);

      try {
        await onCancelSuccess();
      } catch {
        setRefreshWarning(
          'Booking was cancelled, but your booking list could not be refreshed automatically.'
        );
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
    <ModalDialog
      labelledBy="cancel-booking-modal-title"
      isLockedRef={isSubmittingRef}
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      <Button
        variant="secondary"
        size="icon"
        aria-label="Dismiss dialog"
        disabled={isSubmitting}
        onClick={onClose}
        className="absolute right-3.5 top-3.5 h-11 w-11 sm:right-4 sm:top-4"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </Button>

      {isCancelled ? (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="space-y-5 py-2 text-center"
        >
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#0D5C63] text-[#FFFCF7]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#0D5C63]">
              Reservation Updated
            </p>
            <DisplayHeading
              as="h2"
              id="cancel-booking-modal-title"
              size="modal"
              highlight="Cancelled"
              className="mt-1.5"
            >
              Booking
            </DisplayHeading>
            <p className="mt-2 text-sm text-[#555861]">
              Booking #{booking.id} for{' '}
              <span className="font-semibold text-[#121316]">{booking.eventName}</span> has been
              cancelled and your {booking.ticketCount}{' '}
              {booking.ticketCount === 1 ? 'seat has' : 'seats have'} been released.
            </p>
          </div>

          {refreshWarning && (
            <p className="text-xs font-medium text-[#991B1B]">{refreshWarning}</p>
          )}

          <div className="pt-1">
            <Button variant="primary" onClick={onClose} className="w-full sm:w-auto">
              Done
            </Button>
          </div>
        </motion.div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-start gap-3.5 pr-12">
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#FEF2F2] text-[#B91C1C]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#B91C1C]">
                Cancel Reservation
              </p>
              <DisplayHeading
                as="h2"
                id="cancel-booking-modal-title"
                size="modal"
                highlight="Booking?"
                className="mt-1"
              >
                Cancel
              </DisplayHeading>
              <p className="mt-1.5 text-sm text-[#555861]">
                This action cannot be undone. Your reserved seats will be returned to the event.
              </p>
            </div>
          </div>

          <div className="rounded-[5px] border-[1.5px] border-[#121316]/15 bg-[#F7F3EC] p-4 text-sm text-[#121316]/85">
            <p className="heading-card text-lg text-[#121316] break-words">{booking.eventName}</p>
            <p className="mt-1 text-xs text-[#555861]">
              {booking.venue} &middot; {formatEventDate(booking.eventDateTime)}
            </p>
            <p className="mt-1.5 text-xs font-semibold tabular-nums text-[#121316]/80">
              Booking #{booking.id} &middot; {booking.ticketCount}{' '}
              {booking.ticketCount === 1 ? 'ticket' : 'tickets'} &middot;{' '}
              {formatInr(booking.totalPrice)}
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[5px] border-[1.5px] border-[#B91C1C] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              disabled={isSubmitting}
              onClick={onClose}
              className="w-full sm:w-auto"
            >
              Keep Booking
            </Button>

            <Button
              variant="danger-solid"
              disabled={isSubmitting}
              onClick={handleConfirmCancel}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Cancelling...
                </>
              ) : (
                'Confirm Cancellation'
              )}
            </Button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
