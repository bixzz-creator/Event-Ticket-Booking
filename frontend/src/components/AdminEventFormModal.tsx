import { AlertCircle, Loader2, X } from 'lucide-react';
import { FormEvent, useRef, useState } from 'react';
import { getErrorMessage } from '../services/api';
import { createEventApi, updateEventApi } from '../services/eventsApi';
import { EventItem, EventPayload } from '../types/event';
import { istWallClockToUtcIso, toDateTimeLocalValue } from '../utils/dateFormat';
import { EVENT_CATEGORY_OPTIONS } from '../utils/eventMedia';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { ModalDialog } from './ModalDialog';

interface AdminEventFormModalProps {
  mode: 'create' | 'edit';
  initialEvent?: EventItem;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
}

const FIELD_LABEL_CLASS = 'mb-1.5 block text-xs font-semibold text-[#121316]';

const FIELD_INPUT_CLASS =
  'h-11 block w-full rounded-[5px] border-[1.5px] border-[#121316]/30 bg-[#F7F3EC]/70 px-3.5 text-sm text-[#121316] placeholder:text-[#555861]/70 transition-colors focus:border-[#0D5C63] focus:bg-[#FFFCF7] focus:outline-none focus:ring-2 focus:ring-[#0D5C63]/15';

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
      error:
        'All event fields (code, name, venue, category, date/time, price, and seats) are required.',
    };
  }

  const eventDateTimeUtc = istWallClockToUtcIso(dateRaw);
  if (!eventDateTimeUtc) {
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
      eventDateTime: eventDateTimeUtc,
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

    let successMessage = '';
    try {
      if (mode === 'create') {
        await createEventApi(validation.payload);
        successMessage = `Event "${validation.payload.name}" created successfully.`;
      } else if (initialEvent) {
        await updateEventApi(initialEvent.id, validation.payload);
        successMessage = `Event "${validation.payload.name}" updated successfully.`;
      }
    } catch (error) {
      setErrorMessage(
        getErrorMessage(
          error,
          mode === 'create'
            ? 'Unable to create event. Please try again.'
            : 'Unable to update event. Please try again.'
        )
      );
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      return;
    }

    try {
      await onSuccess(successMessage);
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      onClose();
    }
  }

  return (
    <ModalDialog
      labelledBy="admin-event-modal-title"
      isLockedRef={isSubmittingRef}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      panelClassName="p-4 sm:p-6"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#121316]/12 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0D5C63]">
            {mode === 'create' ? 'New Listing' : `Editing Event #${initialEvent?.id}`}
          </p>
          <DisplayHeading
            as="h2"
            id="admin-event-modal-title"
            size="modal"
            highlight={mode === 'create' ? 'Event' : 'Details'}
            className="mt-1"
          >
            {mode === 'create' ? 'Create New' : 'Edit Event'}
          </DisplayHeading>
        </div>

        <Button
          variant="secondary"
          size="icon"
          aria-label="Dismiss dialog"
          disabled={isSubmitting}
          onClick={onClose}
          className="h-11 w-11 shrink-0"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-[5px] border-[1.5px] border-[#B91C1C] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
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
              Ticket Price (INR ₹)
            </label>
            <input
              id="admin-event-price"
              type="number"
              min="0"
              step="any"
              value={ticketPrice}
              disabled={isSubmitting}
              onChange={(e) => setTicketPrice(e.target.value)}
              placeholder="499.00"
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

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#121316]/12 pt-5 sm:flex-row sm:justify-end">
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
                Saving...
              </>
            ) : mode === 'create' ? (
              'Save Event'
            ) : (
              'Save Changes'
            )}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
