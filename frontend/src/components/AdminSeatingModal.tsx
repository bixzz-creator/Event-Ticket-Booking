import { Loader2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { getErrorMessage } from '../services/api';
import { upsertEventSeatingApi } from '../services/seatingApi';
import { EventItem } from '../types/event';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { ModalDialog } from './ModalDialog';

interface AdminSeatingModalProps {
  event: EventItem;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
}

const TIER_DEFAULTS = [
  { code: 'VIP', name: 'VIP', price: 5000, rows: 1, seatsPerRow: 4 },
  { code: 'GOLD', name: 'Gold', price: 3000, rows: 2, seatsPerRow: 6 },
  { code: 'SILVER', name: 'Silver', price: 1500, rows: 2, seatsPerRow: 8 },
  { code: 'GENERAL', name: 'General', price: 800, rows: 2, seatsPerRow: 10 },
];

export function AdminSeatingModal({ event, onClose, onSuccess }: AdminSeatingModalProps) {
  const isSubmittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleEnableReservedSeating() {
    if (isSubmittingRef.current) return;
    setErrorMessage('');
    setIsSubmitting(true);
    isSubmittingRef.current = true;

    try {
      const categories = TIER_DEFAULTS.map((tier, index) => ({
        code: tier.code,
        name: tier.name,
        price: tier.price,
        capacity: tier.rows * tier.seatsPerRow,
        sortOrder: index + 1,
      }));

      const seats = TIER_DEFAULTS.flatMap((tier, tierIndex) => {
        const section = String.fromCharCode(65 + tierIndex);
        const generated = [];
        for (let row = 1; row <= tier.rows; row += 1) {
          for (let seat = 1; seat <= tier.seatsPerRow; seat += 1) {
            generated.push({
              categoryCode: tier.code,
              section,
              rowLabel: String(row),
              seatNumber: String(seat),
              status: seat === 1 && row === 1 ? 'accessible' : 'available',
              isAccessible: seat === 1 && row === 1,
            });
          }
        }
        return generated;
      });

      await upsertEventSeatingApi(event.id, {
        seatingMode: 'reserved',
        categories,
        seats,
      });
      await onSuccess(`Reserved seating enabled for "${event.name}".`);
      onClose();
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Failed to save seating layout.'));
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <ModalDialog
      labelledBy="admin-seating-modal-title"
      isLockedRef={isSubmittingRef}
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#121316]/12 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0D5C63]">
            Ticket Categories
          </p>
          <DisplayHeading
            as="h2"
            id="admin-seating-modal-title"
            size="modal"
            highlight="Layout"
            className="mt-1"
          >
            Seating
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

      <div className="mt-5 space-y-4">
        <p className="text-sm text-[#555861]">
          Enable VIP, Gold, Silver and General inventory with an interactive seat map for{' '}
          <strong>{event.name}</strong>. General-admission book API will be blocked for this event.
        </p>
        <ul className="space-y-2 text-sm">
          {TIER_DEFAULTS.map((tier) => (
            <li
              key={tier.code}
              className="flex items-center justify-between border-b border-[#121316]/10 py-2"
            >
              <span className="font-semibold">
                {tier.name} ({tier.code})
              </span>
              <span>
                ₹{tier.price} · {tier.rows * tier.seatsPerRow} seats
              </span>
            </li>
          ))}
        </ul>
        {errorMessage ? (
          <p className="text-sm font-semibold text-[#B91C1C]" role="alert">
            {errorMessage}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={isSubmitting}
            onClick={() => void handleEnableReservedSeating()}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              'Enable reserved seating'
            )}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
