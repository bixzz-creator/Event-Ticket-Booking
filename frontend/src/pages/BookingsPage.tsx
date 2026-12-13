import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, ArrowUpRight, RefreshCw, Ticket } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingSkeletonList } from '../components/BookingSkeletonList';
import { BookingTicketCard } from '../components/BookingTicketCard';
import { Button } from '../components/Button';
import { CancelBookingModal } from '../components/CancelBookingModal';
import { DisplayHeading } from '../components/DisplayHeading';
import { TicketShareModal } from '../components/TicketShareModal';
import { ToastNotification } from '../components/ToastNotification';
import { getErrorMessage } from '../services/api';
import { getMyBookingsApi } from '../services/bookingsApi';
import { downloadTicketDocument, listMyTicketsApi, type UserTicket } from '../services/ticketsApi';
import { BookingWithEvent } from '../types/booking';
import { resolveEventImage } from '../utils/eventMedia';
import {
  createShareableTicketData,
  createTicketSaveLock,
  describeSaveTicketOutcome,
  renderTicketSouvenirToCanvas,
  saveTicketImage,
  type ShareableTicketData,
} from '../utils/ticketShare';

function toShareableTicketData(booking: BookingWithEvent): ShareableTicketData {
  return createShareableTicketData({
    eventName: booking.eventName,
    category: booking.category,
    venue: booking.venue,
    eventDateTime: booking.eventDateTime,
    ticketCount: booking.ticketCount,
    bookingId: booking.id,
    status: booking.status,
    totalPrice: booking.totalPrice,
    coverImageUrl: booking.coverImageUrl,
  });
}

export function BookingsPage() {
  const prefersReducedMotion = useReducedMotion();
  const requestIdRef = useRef(0);

  const [bookings, setBookings] = useState<BookingWithEvent[]>([]);
  const [tickets, setTickets] = useState<UserTicket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [bookingToCancel, setBookingToCancel] = useState<BookingWithEvent | null>(null);
  const [bookingToShare, setBookingToShare] = useState<BookingWithEvent | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const saveLockRef = useRef(createTicketSaveLock());

  const fetchBookings = useCallback(async (options?: { silent?: boolean }) => {
    const currentRequestId = ++requestIdRef.current;

    if (!options?.silent) {
      setIsLoading(true);
      setErrorMessage('');
    }

    try {
      const [data, ticketData] = await Promise.all([
        getMyBookingsApi(),
        listMyTicketsApi().catch(() => ({ tickets: [] as UserTicket[] })),
      ]);
      if (currentRequestId === requestIdRef.current) {
        setBookings(data.bookings);
        setTickets(Array.isArray(ticketData.tickets) ? ticketData.tickets : []);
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

  async function handleQuickSave(booking: BookingWithEvent) {
    if (booking.status !== 'confirmed') {
      return;
    }

    const outcome = await saveLockRef.current.run(async () => {
      const shareData = toShareableTicketData(booking);
      const media = resolveEventImage(booking.category, booking.coverImageUrl);
      const dataUrl = await renderTicketSouvenirToCanvas(shareData, {
        imageUrl: media.src,
      });
      return saveTicketImage(dataUrl, shareData);
    });

    setToastMessage(describeSaveTicketOutcome(outcome).text);
  }

  const confirmedCount = bookings.filter((b) => b.status === 'confirmed').length;
  const cancelledCount = bookings.filter((b) => b.status === 'cancelled').length;

  return (
    <main className="min-h-[60vh] bg-[#F7F3EC] text-[#121316]">
      <ToastNotification message={toastMessage} onDismiss={() => setToastMessage(null)} />

      <div className="mx-auto max-w-6xl space-y-6 px-3 py-8 sm:space-y-8 sm:px-6 sm:py-12 lg:px-8">
        <motion.header
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="surface-card-lg flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-8"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D5C63]">
              Ticket Wallet
            </p>
            <DisplayHeading as="h1" size="page" highlight="Bookings" className="mt-1.5">
              My
            </DisplayHeading>
            <p className="mt-2.5 text-sm text-[#555861]">
              View your confirmed reservations, share ticket souvenirs, or manage bookings.
            </p>
          </div>

          {!isLoading && !errorMessage && (
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
              <span className="rounded-[5px] border-[1.5px] border-[#121316] bg-[#0D5C63] px-3.5 py-1.5 tabular-nums text-[#FFFCF7]">
                {confirmedCount} Confirmed
              </span>
              <span className="rounded-[5px] border-[1.5px] border-[#121316]/25 bg-[#F7F3EC] px-3.5 py-1.5 tabular-nums text-[#121316]">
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
            className="surface-card flex flex-col items-start justify-between gap-4 p-5 text-[#121316] sm:flex-row sm:items-center sm:p-6"
          >
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-[#121316]">Unable to load bookings</p>
                <p className="mt-1 text-sm text-[#555861]">{errorMessage}</p>
              </div>
            </div>

            <Button variant="primary" onClick={() => void fetchBookings()} className="shrink-0">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try Again
            </Button>
          </div>
        ) : bookings.length === 0 ? (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="surface-card flex flex-col items-center justify-center px-5 py-14 text-center sm:px-6 sm:py-16"
          >
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#0D5C63] text-[#FFFCF7]">
              <Ticket className="h-6 w-6" aria-hidden="true" />
            </div>
            <DisplayHeading as="h2" size="section" highlight="Yet" className="mt-4">
              No Bookings
            </DisplayHeading>
            <p className="mt-2 max-w-md text-sm text-[#555861]">
              You haven&apos;t booked any event tickets yet. Browse upcoming concerts, theater,
              comedy, and sports to reserve your seats.
            </p>
            <Link to="/events" className="btn-eh btn-eh-primary mt-6 h-11 px-6 text-sm">
              <span>Browse Upcoming Events</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </motion.div>
        ) : (
          <section aria-label="Your booked passes" className="space-y-5">
            {bookings.map((booking, index) => (
              <BookingTicketCard
                key={booking.id}
                booking={booking}
                index={index}
                tickets={tickets.filter((ticket) => ticket.bookingId === booking.id)}
                onRequestCancel={(chosen) => setBookingToCancel(chosen)}
                onRequestShare={(chosen) => setBookingToShare(chosen)}
                onRequestSave={(chosen) => void handleQuickSave(chosen)}
                onDownloadDocument={(ticketRef, kind) => void downloadTicketDocument(ticketRef, kind)}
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

      {bookingToShare && bookingToShare.status === 'confirmed' && (
        <TicketShareModal
          ticketData={toShareableTicketData(bookingToShare)}
          onClose={() => setBookingToShare(null)}
        />
      )}
    </main>
  );
}
