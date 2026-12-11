import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, AlertTriangle, Loader2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { getErrorMessage } from '../services/api';
import { deleteEventApi } from '../services/eventsApi';
import { EventItem } from '../types/event';
import { formatEventDate } from '../utils/dateFormat';

interface AdminDeleteEventModalProps {
  event: EventItem;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function AdminDeleteEventModal({
  event,
  onClose,
  onSuccess,
}: AdminDeleteEventModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const isSubmittingRef = useRef(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useAccessibleDialog({
    dialogRef,
    isLockedRef: isSubmittingRef,
    onClose,
  });

  async function handleConfirmDelete() {
    if (isSubmittingRef.current) {
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);
    isSubmittingRef.current = true;

    try {
      await deleteEventApi(event.id);
      await onSuccess(`Event "${event.name}" deleted successfully.`);
      onClose();
    } catch (error) {
      setErrorMessage(
        getErrorMessage(error, 'Unable to delete this event. Please try again.')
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
        aria-labelledby="admin-delete-modal-title"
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

        <div className="space-y-5">
          <div className="flex items-start gap-3.5 pr-8">
            <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-rose-400">
                Permanent Action
              </p>
              <h2
                id="admin-delete-modal-title"
                className="font-display mt-1 text-3xl tracking-wider text-white"
              >
                Delete Event?
              </h2>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#08080c] p-4 text-sm text-zinc-300">
            <p className="font-semibold text-white">{event.name}</p>
            <p className="mt-1 text-xs text-zinc-400">
              {event.eventCode} · {event.venue} · {event.category}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              {formatEventDate(event.eventDateTime)} · {event.availableSeats} seats available
            </p>
          </div>

          <p className="text-sm text-zinc-400">
            This permanently removes the event listing. Events with existing customer bookings are
            protected and cannot be deleted.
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
              Keep Event
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleConfirmDelete}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-500/25 transition-colors hover:bg-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Deleting...
                </>
              ) : (
                'Confirm Delete'
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
