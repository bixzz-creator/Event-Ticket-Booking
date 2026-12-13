import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/Button';
import { DisplayHeading } from '../components/DisplayHeading';
import { getErrorMessage } from '../services/api';
import {
  createSeatHoldApi,
  getEventCategoriesApi,
  getEventSeatsApi,
} from '../services/seatingApi';
import { SeatMapSeat, TicketCategory } from '../types/seating';
import { formatTicketPrice } from '../utils/currency';

function seatAriaLabel(seat: SeatMapSeat): string {
  return `Seat ${seat.section}-${seat.rowLabel}${seat.seatNumber}`;
}

function seatClass(status: string, selected: boolean): string {
  if (selected) {
    return 'bg-[#0D5C63] text-[#FFFCF7] border-[#121316]';
  }
  switch (status) {
    case 'available':
      return 'bg-[#FFFCF7] text-[#121316] border-[#121316] hover:bg-[#E7F6F7]';
    case 'accessible':
      return 'bg-[#D8F3F5] text-[#121316] border-[#0D5C63] hover:bg-[#C5ECF0]';
    case 'held':
      return 'bg-[#F5D76E] text-[#121316] border-[#121316] opacity-80 cursor-not-allowed';
    case 'booked':
    case 'reserved':
      return 'bg-[#121316] text-[#FFFCF7] border-[#121316] opacity-70 cursor-not-allowed';
    default:
      return 'bg-[#EFEAE0] border-[#121316]';
  }
}

export function SeatSelectionPage() {
  const { id } = useParams();
  const eventId = Number(id);
  const navigate = useNavigate();
  const [seats, setSeats] = useState<SeatMapSeat[]>([]);
  const [categories, setCategories] = useState<TicketCategory[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isHolding, setIsHolding] = useState(false);

  useEffect(() => {
    if (!Number.isInteger(eventId) || eventId <= 0) {
      setErrorMessage('Invalid event.');
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const [layout, categoryPayload] = await Promise.all([
          getEventSeatsApi(eventId),
          getEventCategoriesApi(eventId),
        ]);
        if (cancelled) return;
        if (layout.seatingMode !== 'reserved') {
          navigate(`/events/${eventId}`, { replace: true });
          return;
        }
        setSeats(layout.seats);
        setCategories(categoryPayload.categories);
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(getErrorMessage(error, 'Failed to load seating layout.'));
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [eventId, navigate]);

  const selectedTotal = useMemo(() => {
    return selected.reduce((sum, seatId) => {
      const seat = seats.find((entry) => entry.id === seatId);
      if (!seat) return sum;
      const category = categories.find((entry) => entry.code === seat.categoryCode);
      return sum + (category?.price ?? 0);
    }, 0);
  }, [selected, seats, categories]);

  function toggleSeat(seat: SeatMapSeat) {
    if (seat.status !== 'available' && seat.status !== 'accessible') return;
    setSelected((current) =>
      current.includes(seat.id)
        ? current.filter((id) => id !== seat.id)
        : [...current, seat.id]
    );
  }

  async function handleContinue() {
    if (!selected.length) {
      setErrorMessage('Select at least one seat to continue.');
      return;
    }
    setIsHolding(true);
    setErrorMessage('');
    try {
      const { hold } = await createSeatHoldApi(eventId, selected);
      navigate(`/checkout?eventId=${eventId}&holdId=${hold.id}`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Could not reserve seats. Please retry.'));
      try {
        const layout = await getEventSeatsApi(eventId);
        setSeats(layout.seats);
        setSelected([]);
      } catch {
        // ignore refresh errors
      }
    } finally {
      setIsHolding(false);
    }
  }

  if (isLoading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="h-10 w-1/2 animate-pulse rounded bg-[#EFEAE0]" />
        <div className="mt-6 grid grid-cols-8 gap-2">
          {Array.from({ length: 16 }).map((_, index) => (
            <div key={index} className="h-10 animate-pulse rounded-[5px] bg-[#EFEAE0]" />
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <DisplayHeading as="h1" size="page" highlight="Seats">
        Select
      </DisplayHeading>
      <p className="mt-2 max-w-2xl text-sm text-[#555861]">
        Choose your seats for a temporary 5-minute hold, then continue to EventHub demo checkout.
        No real money is collected on the next step.
      </p>

      <div className="mt-6 flex flex-wrap gap-3 text-xs font-semibold uppercase tracking-wide">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 border border-[#121316] bg-[#FFFCF7]" /> Available
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 border border-[#0D5C63] bg-[#D8F3F5]" /> Accessible
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 border border-[#121316] bg-[#0D5C63]" /> Selected
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 border border-[#121316] bg-[#F5D76E]" /> Held
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 border border-[#121316] bg-[#121316]" /> Booked
        </span>
      </div>

      {categories.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {categories.map((category) => (
            <span
              key={category.id}
              className="border-[1.5px] border-[#121316] bg-[#FFFCF7] px-3 py-1 text-xs font-semibold shadow-[2px_2px_0_#121316]"
            >
              {category.name}: {formatTicketPrice(category.price)} · {category.availableCount} left
            </span>
          ))}
        </div>
      )}

      <section
        className="mt-6 rounded-[5px] border-[1.5px] border-[#121316] bg-[#EFEAE0] p-4 shadow-[6px_6px_0_#121316]"
        aria-label="Seating layout"
      >
        <div className="mb-4 rounded-[5px] bg-[#121316] px-4 py-2 text-center text-xs font-semibold uppercase tracking-[0.2em] text-[#68C6CE]">
          Stage
        </div>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
          {seats.map((seat) => {
            const isSelected = selected.includes(seat.id);
            const disabled = seat.status !== 'available' && seat.status !== 'accessible';
            return (
              <button
                key={seat.id}
                type="button"
                aria-label={seatAriaLabel(seat)}
                aria-pressed={isSelected}
                disabled={disabled}
                onClick={() => toggleSeat(seat)}
                className={`min-h-11 rounded-[5px] border-[1.5px] text-xs font-bold transition ${seatClass(
                  seat.status,
                  isSelected
                )}`}
              >
                {seat.section}
                {seat.rowLabel}
                {seat.seatNumber}
              </button>
            );
          })}
        </div>
      </section>

      {errorMessage ? (
        <p className="mt-4 text-sm font-semibold text-[#B91C1C]" role="alert">
          {errorMessage}
        </p>
      ) : null}

      <div className="mt-6 flex flex-col gap-3 border-t-[1.5px] border-[#121316] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-[#555861]">{selected.length} seat(s) selected</p>
          <p className="font-hero text-2xl uppercase">{formatTicketPrice(selectedTotal)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/events/${eventId}`} className="btn-eh btn-eh-paper inline-flex h-11 items-center px-4">
            Back
          </Link>
          <Button
            variant="primary"
            disabled={!selected.length || isHolding}
            onClick={() => void handleContinue()}
          >
            {isHolding ? 'Reserving…' : 'Continue to checkout'}
          </Button>
        </div>
      </div>
    </main>
  );
}
