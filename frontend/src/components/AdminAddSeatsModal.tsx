import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Loader2, PlusCircle, X } from 'lucide-react';
import { FormEvent, useRef, useState } from 'react';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { getErrorMessage } from '../services/api';
import { addEventSeatsApi } from '../services/eventsApi';
import { EventItem } from '../types/event';

interface AdminAddSeatsModalProps {
  event: EventItem;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
}

function validateSeatsToAdd(
  rawValue: string
): { valid: true; seats: number } | { valid: false; error: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a positive whole number of seats to add.' };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, error: 'Seats to add must be a positive whole number.' };
  }

  if (!Number.isInteger(parsed)) {
    return { valid: false, error: 'Seats to add must be a whole number.' };
  }

  return { valid: true, seats: parsed };
}

export function AdminAddSeatsModal({
  event,
  onClose,
  onSuccess,
}: AdminAddSeatsModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const isSubmittingRef = useRef(false);

  const [seatsInput, setSeatsInput] = useState('10');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useAccessibleDialog({
    dialogRef,
    isLockedRef: isSubmittingRef,
    onClose,
  });

  const parsedSeats = Number(seatsInput);
  const previewAdditional =
    Number.isInteger(parsedSeats) && parsedSeats > 0 ? parsedSeats : 0;

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();

    if (isSubmittingRef.current) {
      return;
    }

    const validation = validateSeatsToAdd(seatsInput);
    if (!validation.valid) {
      setErrorMessage(validation.error);
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);
    isSubmittingRef.current = true;

    try {
      await addEventSeatsApi(event.id, validation.seats);
      await onSuccess(
        `Added ${validation.seats} ${validation.seats === 1 ? 'seat' : 'seats'} to "${event.name}".`
      );
      onClose();
    } catch (error) {
      setErrorMessage(
        getErrorMessage(error, 'Unable to add seats right now. Please try again.')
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
        aria-labelledby="admin-add-seats-modal-title"
        tabIndex={-1}
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="relative my-auto max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/15 bg-[#0c0c11] p-6 text-zinc-100 shadow-2xl shadow-black/80 focus:outline-none"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              Seat Capacity
            </p>
            <h2
              id="admin-add-seats-modal-title"
              className="font-display mt-1 text-3xl tracking-wider text-white"
            >
              Add Event Seats
            </h2>
          </div>

          <button
            type="button"
            aria-label="Dismiss dialog"
            disabled={isSubmitting}
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-300 transition-colors hover:border-orange-500/60 hover:text-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#08080c] p-4 text-sm">
            <p className="font-semibold text-white">{event.name}</p>
            <p className="mt-1 text-xs text-zinc-400">
              {event.eventCode} · Currently{' '}
              <span className="font-semibold text-zinc-200">{event.availableSeats}</span> available
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="admin-add-seats-input"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
            >
              Seats to Add
            </label>
            <input
              id="admin-add-seats-input"
              type="number"
              min="1"
              step="any"
              value={seatsInput}
              disabled={isSubmitting}
              onChange={(e) => {
                setErrorMessage('');
                setSeatsInput(e.target.value);
              }}
              className="mt-1.5 block w-full rounded-xl border border-white/10 bg-[#07070a] px-3.5 py-2.5 text-sm font-semibold text-zinc-100 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
            <p className="mt-2 text-xs text-zinc-400">
              Updated seat total:{' '}
              <span className="font-bold text-orange-400">
                {event.availableSeats + previewAdditional}
              </span>
            </p>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-bold text-black shadow-lg shadow-orange-500/25 transition-all hover:bg-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Adding...
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Add Seats
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
