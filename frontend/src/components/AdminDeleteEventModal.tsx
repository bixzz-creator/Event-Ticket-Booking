import { AlertCircle, AlertTriangle, Loader2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { getErrorMessage } from '../services/api';
import { deleteEventApi } from '../services/eventsApi';
import { EventItem } from '../types/event';
import { formatEventDate } from '../utils/dateFormat';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { ModalDialog } from './ModalDialog';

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
  const isSubmittingRef = useRef(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleConfirmDelete() {
    if (isSubmittingRef.current) {
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);
    isSubmittingRef.current = true;

    try {
      await deleteEventApi(event.id);
    } catch (error) {
      setErrorMessage(
        getErrorMessage(error, 'Unable to delete this event. Please try again.')
      );
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      return;
    }

    try {
      await onSuccess(`Event "${event.name}" deleted successfully.`);
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      onClose();
    }
  }

  return (
    <ModalDialog
      labelledBy="admin-delete-modal-title"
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

      <div className="space-y-5">
        <div className="flex items-start gap-3.5 pr-12">
          <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#FEF2F2] text-[#B91C1C]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#B91C1C]">
              Permanent Action
            </p>
            <DisplayHeading
              as="h2"
              id="admin-delete-modal-title"
              size="modal"
              highlight="Event?"
              className="mt-1"
            >
              Delete
            </DisplayHeading>
          </div>
        </div>

        <div className="rounded-[5px] border-[1.5px] border-[#121316]/15 bg-[#F7F3EC] p-4 text-sm text-[#121316]/80">
          <p className="heading-card text-lg text-[#121316] break-words">{event.name}</p>
          <p className="mt-1 text-xs text-[#555861]">
            {event.eventCode} &middot; {event.venue} &middot; {event.category}
          </p>
          <p className="mt-1 text-xs text-[#555861]">
            {formatEventDate(event.eventDateTime)} &middot; {event.availableSeats} seats available
          </p>
        </div>

        <p className="text-sm text-[#555861]">
          This permanently removes the event listing. Events with existing customer bookings are
          protected and cannot be deleted.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[5px] border-[1.5px] border-[#B91C1C] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#121316]/12 pt-4 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            disabled={isSubmitting}
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            Keep Event
          </Button>

          <Button
            variant="danger-solid"
            disabled={isSubmitting}
            onClick={handleConfirmDelete}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Deleting...
              </>
            ) : (
              'Confirm Delete'
            )}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
