import { AlertCircle, Loader2, PlusCircle, X } from 'lucide-react';
import { FormEvent, useRef, useState } from 'react';
import { getErrorMessage } from '../services/api';
import { addEventSeatsApi } from '../services/eventsApi';
import { EventItem } from '../types/event';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { ModalDialog } from './ModalDialog';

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

export function AdminAddSeatsModal({ event, onClose, onSuccess }: AdminAddSeatsModalProps) {
  const isSubmittingRef = useRef(false);

  const [seatsInput, setSeatsInput] = useState('10');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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
    } catch (error) {
      setErrorMessage(
        getErrorMessage(error, 'Unable to add seats right now. Please try again.')
      );
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      return;
    }

    try {
      await onSuccess(
        `Added ${validation.seats} ${validation.seats === 1 ? 'seat' : 'seats'} to "${event.name}".`
      );
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      onClose();
    }
  }

  return (
    <ModalDialog
      labelledBy="admin-add-seats-modal-title"
      isLockedRef={isSubmittingRef}
      onClose={onClose}
      maxWidthClass="max-w-md"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#121316]/12 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0D5C63]">
            Seat Capacity
          </p>
          <DisplayHeading
            as="h2"
            id="admin-add-seats-modal-title"
            size="modal"
            highlight="Seats"
            className="mt-1"
          >
            Add Event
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

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
        <div className="rounded-[5px] border-[1.5px] border-[#121316]/15 bg-[#F7F3EC] p-4 text-sm">
          <p className="heading-card text-lg text-[#121316] break-words">{event.name}</p>
          <p className="mt-1 text-xs text-[#555861]">
            {event.eventCode} &middot; Currently{' '}
            <span className="font-semibold tabular-nums text-[#121316]">
              {event.availableSeats}
            </span>{' '}
            available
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

        <div>
          <label
            htmlFor="admin-add-seats-input"
            className="mb-1.5 block text-xs font-semibold text-[#121316]"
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
            className="h-11 block w-full rounded-[5px] border-[1.5px] border-[#121316]/30 bg-[#F7F3EC]/70 px-3.5 text-sm font-semibold tabular-nums text-[#121316] focus:border-[#0D5C63] focus:bg-[#FFFCF7] focus:outline-none focus:ring-2 focus:ring-[#0D5C63]/15"
          />
          <p className="mt-2 text-xs text-[#555861]">
            Updated seat total:{' '}
            <span className="font-semibold tabular-nums text-[#0D5C63]">
              {event.availableSeats + previewAdditional}
            </span>
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#121316]/12 pt-4 sm:flex-row sm:justify-end">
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
                Adding...
              </>
            ) : (
              <>
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Add Seats
              </>
            )}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
