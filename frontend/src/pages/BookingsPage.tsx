import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, RefreshCw, Ticket } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingSkeletonList } from '../components/BookingSkeletonList';
import { BookingTicketCard } from '../components/BookingTicketCard';
import { CancelBookingModal } from '../components/CancelBookingModal';
import { getErrorMessage } from '../services/api';
import { getMyBookingsApi } from '../services/bookingsApi';
import { BookingWithEvent } from '../types/booking';

export function BookingsPage() {
  const prefersReducedMotion = useReducedMotion();
  const requestIdRef = useRef(0);

  const [bookings, setBookings] = useState<BookingWithEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [bookingToCancel, setBookingToCancel] = useState<BookingWithEvent | null>(null);

  const fetchBookings = useCallback(async (options?: { silent?: boolean }) => {
    const currentRequestId = ++requestIdRef.current;

    if (!options?.silent) {
      setIsLoading(true);
      setErrorMessage('');
    }

    try {
      const data = await getMyBookingsApi();
      if (currentRequestId === requestIdRef.current) {
        setBookings(data.bookings);
      }
    } catch (error) {
      if (options?.silent) {
        throw error;
      }
      if (currentRequestId === requestIdRef.current) {
        setErrorMessage(getErrorMessage(error, 'Failed to load your bookings.'));
        setBookings([]);
      }
    } finally {
      if (currentRequestId === requestIdRef.current && !options?.silent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchBookings();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchBookings]);

  const confirmedCount = bookings.filter((b) => b.status === 'confirmed').length;
  const cancelledCount = bookings.filter((b) => b.status === 'cancelled').length;

  return (
    <main className="min-h-screen bg-[#050507] text-zinc-100">
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-6 lg:px-8">
        <motion.header
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="flex flex-col gap-6 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-orange-400">
              Digital Ticket Wallet
            </p>
            <h1 className="font-display mt-1 text-5xl tracking-wider text-white sm:text-6xl">
              My Bookings
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              Access your verified event passes and manage upcoming reservations.
            </p>
          </div>

          {!isLoading && !errorMessage && (
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <span className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-emerald-300">
                {confirmedCount} Confirmed
              </span>
              <span className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-zinc-300">
                {cancelledCount} Cancelled
              </span>
            </div>
          )}
        </motion.header>

        {isLoading ? (
          <BookingSkeletonList />
        ) : errorMessage ? (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-6 text-rose-200 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
              <div>
                <p className="font-semibold text-rose-100">Unable to load bookings</p>
                <p className="mt-1 text-sm text-rose-300">{errorMessage}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchBookings()}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/20 px-4 py-2 text-sm font-semibold text-rose-100 transition-colors hover:bg-rose-500/30 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try Again
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0c0c11] px-6 py-16 text-center">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-orange-500/30 bg-orange-500/10 text-orange-400">
              <Ticket className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="font-display mt-5 text-3xl tracking-wider text-white">
              No Bookings Yet
            </h2>
            <p className="mt-2 max-w-md text-sm text-zinc-400">
              You haven&apos;t booked any event passes yet. Explore live concerts, summits, and
              shows to reserve your seats.
            </p>
            <Link
              to="/events"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-orange-500 px-6 py-2.5 text-sm font-bold text-black shadow-lg shadow-orange-500/25 transition-all hover:bg-orange-400"
            >
              Browse Upcoming Events
            </Link>
          </div>
        ) : (
          <section aria-label="Your booked passes" className="space-y-5">
            {bookings.map((booking, index) => (
              <BookingTicketCard
                key={booking.id}
                booking={booking}
                index={index}
                onRequestCancel={(chosen) => setBookingToCancel(chosen)}
              />
            ))}
          </section>
        )}
      </div>

      {bookingToCancel && (
        <CancelBookingModal
          booking={bookingToCancel}
          onClose={() => setBookingToCancel(null)}
          onCancelSuccess={() => fetchBookings({ silent: true })}
        />
      )}
    </main>
  );
}
