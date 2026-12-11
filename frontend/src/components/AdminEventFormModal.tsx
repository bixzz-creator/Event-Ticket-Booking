import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { FormEvent, useRef, useState } from 'react';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { getErrorMessage } from '../services/api';
import { createEventApi, updateEventApi } from '../services/eventsApi';
import { EventItem, EventPayload } from '../types/event';
import { toDateTimeLocalValue } from '../utils/dateFormat';
import { EVENT_CATEGORY_OPTIONS } from '../utils/eventMedia';

interface AdminEventFormModalProps {
  mode: 'create' | 'edit';
  initialEvent?: EventItem;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
}

const FIELD_LABEL_CLASS =
  'block text-xs font-semibold uppercase tracking-wider text-zinc-400';

const FIELD_INPUT_CLASS =
  'mt-1.5 block w-full rounded-xl border border-white/10 bg-[#07070a] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20';

function validateEventForm(values: {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: string;
  availableSeats: string;
}): { valid: true; payload: EventPayload } | { valid: false; error: string } {
  const eventCode = values.eventCode.trim();
  const name = values.name.trim();
  const venue = values.venue.trim();
  const category = values.category.trim();
  const dateRaw = values.eventDateTime.trim();
  const priceRaw = values.ticketPrice.trim();
  const seatsRaw = values.availableSeats.trim();

  if (!eventCode || !name || !venue || !category || !dateRaw || !priceRaw || !seatsRaw) {
    return {
      valid: false,
      error: 'All event fields (code, name, venue, category, date/time, price, and seats) are required.',
    };
  }

  const parsedDate = new Date(dateRaw);
  if (Number.isNaN(parsedDate.getTime())) {
    return { valid: false, error: 'Please enter a valid event date and time.' };
  }

  const ticketPrice = Number(priceRaw);
  if (!Number.isFinite(ticketPrice) || ticketPrice < 0) {
    return { valid: false, error: 'Ticket price must be a non-negative number (0 or greater).' };
  }

  const availableSeats = Number(seatsRaw);
  if (!Number.isFinite(availableSeats) || availableSeats < 0) {
    return {
      valid: false,
      error: 'Available seats must be a non-negative whole number (0 or greater).',
    };
  }

  if (!Number.isInteger(availableSeats)) {
    return { valid: false, error: 'Available seats must be a whole number.' };
  }

  return {
    valid: true,
    payload: {
      eventCode,
      name,
      venue,
      category,
      eventDateTime: parsedDate.toISOString(),
      ticketPrice,
      availableSeats,
    },
  };
}

export function AdminEventFormModal({
  mode,
  initialEvent,
  onClose,
  onSuccess,
}: AdminEventFormModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const isSubmittingRef = useRef(false);

  const [eventCode, setEventCode] = useState(initialEvent?.eventCode ?? '');
  const [name, setName] = useState(initialEvent?.name ?? '');
  const [venue, setVenue] = useState(initialEvent?.venue ?? '');
  const [category, setCategory] = useState(initialEvent?.category ?? '');
  const [eventDateTime, setEventDateTime] = useState(
    initialEvent ? toDateTimeLocalValue(initialEvent.eventDateTime) : ''
  );
  const [ticketPrice, setTicketPrice] = useState(
    initialEvent !== undefined ? String(initialEvent.ticketPrice) : ''
  );
  const [availableSeats, setAvailableSeats] = useState(
    initialEvent !== undefined ? String(initialEvent.availableSeats) : ''
  );
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useAccessibleDialog({
    dialogRef,
    isLockedRef: isSubmittingRef,
    onClose,
  });

  const hasCustomCategory =
    Boolean(category) &&
    !EVENT_CATEGORY_OPTIONS.some(
      (option) => option.value.toLowerCase() === category.toLowerCase()
    );

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();

    if (isSubmittingRef.current) {
      return;
    }

    const validation = validateEventForm({
      eventCode,
      name,
      venue,
      category,
      eventDateTime,
      ticketPrice,
      availableSeats,
    });

    if (!validation.valid) {
      setErrorMessage(validation.error);
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);
    isSubmittingRef.current = true;

    try {
      if (mode === 'create') {
        await createEventApi(validation.payload);
        await onSuccess(`Event "${validation.payload.name}" created successfully.`);
      } else if (initialEvent) {
        await updateEventApi(initialEvent.id, validation.payload);
        await onSuccess(`Event "${validation.payload.name}" updated successfully.`);
      }
      onClose();
    } catch (error) {
      setErrorMessage(
        getErrorMessage(
          error,
          mode === 'create'
            ? 'Unable to create event. Please try again.'
            : 'Unable to update event. Please try again.'
        )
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
        aria-labelledby="admin-event-modal-title"
        tabIndex={-1}
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="relative my-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0c0c11] p-6 text-zinc-100 shadow-2xl shadow-black/80 focus:outline-none sm:p-7"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              {mode === 'create' ? 'New Listing' : `Editing #${initialEvent?.id}`}
            </p>
            <h2
              id="admin-event-modal-title"
              className="font-display mt-1 text-3xl tracking-wider text-white sm:text-4xl"
            >
              {mode === 'create' ? 'Create New Event' : 'Edit Event Details'}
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

        {errorMessage && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-event-code" className={FIELD_LABEL_CLASS}>
                Event Code
              </label>
              <input
                id="admin-event-code"
                type="text"
                value={eventCode}
                disabled={isSubmitting}
                onChange={(e) => setEventCode(e.target.value)}
                placeholder="EVT-MUS-101"
                className={FIELD_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-event-category" className={FIELD_LABEL_CLASS}>
                Category
              </label>
              <select
                id="admin-event-category"
                value={category}
                disabled={isSubmitting}
                onChange={(e) => setCategory(e.target.value)}
                className={FIELD_INPUT_CLASS}
              >
                <option value="">Select a category</option>
                {hasCustomCategory && <option value={category}>{category}</option>}
                {EVENT_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="admin-event-name" className={FIELD_LABEL_CLASS}>
              Event Name
            </label>
            <input
              id="admin-event-name"
              type="text"
              value={name}
              disabled={isSubmitting}
              onChange={(e) => setName(e.target.value)}
              placeholder="Neon Skyline Concert"
              className={FIELD_INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-event-venue" className={FIELD_LABEL_CLASS}>
                Venue
              </label>
              <input
                id="admin-event-venue"
                type="text"
                value={venue}
                disabled={isSubmitting}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Grand Arena"
                className={FIELD_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-event-datetime" className={FIELD_LABEL_CLASS}>
                Event Date &amp; Time
              </label>
              <input
                id="admin-event-datetime"
                type="datetime-local"
                value={eventDateTime}
                disabled={isSubmitting}
                onChange={(e) => setEventDateTime(e.target.value)}
                className={FIELD_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-event-price" className={FIELD_LABEL_CLASS}>
                Ticket Price ($)
              </label>
              <input
                id="admin-event-price"
                type="number"
                min="0"
                step="any"
                value={ticketPrice}
                disabled={isSubmitting}
                onChange={(e) => setTicketPrice(e.target.value)}
                placeholder="0.00"
                className={FIELD_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-event-seats" className={FIELD_LABEL_CLASS}>
                Available Seats
              </label>
              <input
                id="admin-event-seats"
                type="number"
                min="0"
                step="any"
                value={availableSeats}
                disabled={isSubmitting}
                onChange={(e) => setAvailableSeats(e.target.value)}
                placeholder="100"
                className={FIELD_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-6 py-2.5 text-sm font-bold text-black shadow-lg shadow-orange-500/25 transition-all hover:bg-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : mode === 'create' ? (
                'Save Event'
              ) : (
                'Save Changes'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
