import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Edit3,
  Plus,
  PlusCircle,
  RefreshCw,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminAddSeatsModal } from '../components/AdminAddSeatsModal';
import { AdminDeleteEventModal } from '../components/AdminDeleteEventModal';
import { AdminEventFormModal } from '../components/AdminEventFormModal';
import { getErrorMessage } from '../services/api';
import { getUpcomingEventsApi } from '../services/eventsApi';
import { EventItem } from '../types/event';
import { formatEventDate } from '../utils/dateFormat';

type ActiveModal =
  | { type: 'create' }
  | { type: 'edit'; event: EventItem }
  | { type: 'delete'; event: EventItem }
  | { type: 'addSeats'; event: EventItem }
  | null;

export function AdminPage() {
  const prefersReducedMotion = useReducedMotion();
  const requestIdRef = useRef(0);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  const fetchEvents = useCallback(async (options?: { silent?: boolean }) => {
    const currentRequestId = ++requestIdRef.current;
    if (!options?.silent) {
      setIsLoading(true);
      setErrorMessage('');
    }

    try {
      const data = await getUpcomingEventsApi();
      if (currentRequestId === requestIdRef.current) {
        setEvents(data.events);
      }
      return true;
    } catch (error) {
      if (options?.silent) {
        return false;
      }
      if (currentRequestId === requestIdRef.current) {
        setErrorMessage(getErrorMessage(error, 'Failed to load upcoming events.'));
        setEvents([]);
      }
      return false;
    } finally {
      if (currentRequestId === requestIdRef.current && !options?.silent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchEvents();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchEvents]);

  async function handleMutationSuccess(message: string) {
    const refreshed = await fetchEvents({ silent: true });
    setSuccessNotice(
      refreshed
        ? message
        : `${message} Live schedule could not be refreshed automatically — click Refresh to sync.`
    );
  }

  const totalUpcomingEvents = events.length;
  const totalAvailableSeats = events.reduce((sum, event) => sum + event.availableSeats, 0);
  const soldOutCount = events.filter((event) => event.availableSeats === 0).length;

  return (
    <main className="min-h-screen bg-[#050507] text-zinc-100">
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-12 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.header
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-orange-400">
              EventHub Control Center
            </p>
            <h1 className="font-display mt-1 text-5xl tracking-wider text-white sm:text-6xl">
              Admin Dashboard
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              Create, edit, delete, and manage seat inventory for upcoming live events.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal({ type: 'create' })}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-bold text-black shadow-lg shadow-orange-500/25 transition-all hover:bg-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Event
          </button>
        </motion.header>

        {/* Success Notification */}
        {successNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-500/35 bg-emerald-950/35 px-5 py-3.5 text-sm text-emerald-200"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <span>{successNotice}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setSuccessNotice('')}
              className="rounded-lg p-1 text-emerald-300 transition-colors hover:bg-emerald-500/15 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Summary KPI Cards */}
        <section
          aria-label="Upcoming event metrics"
          className="grid grid-cols-1 gap-5 sm:grid-cols-3"
        >
          <div className="rounded-2xl border border-white/10 bg-[#0c0c11] p-5 shadow-xl shadow-black/40">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Upcoming Events
              </p>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-orange-500/30 bg-orange-500/10 text-orange-400">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="font-display mt-3 text-4xl tracking-wider text-white">
              {isLoading ? '—' : totalUpcomingEvents}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0c0c11] p-5 shadow-xl shadow-black/40">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Available Seats
              </p>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="font-display mt-3 text-4xl tracking-wider text-white">
              {isLoading ? '—' : totalAvailableSeats}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0c0c11] p-5 shadow-xl shadow-black/40">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Sold-Out Events
              </p>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
                <Ticket className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="font-display mt-3 text-4xl tracking-wider text-white">
              {isLoading ? '—' : soldOutCount}
            </p>
          </div>
        </section>

        {/* Upcoming Events Table Section */}
        <section
          aria-labelledby="admin-upcoming-events-heading"
          className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c11] shadow-2xl shadow-black/40"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-6">
            <div>
              <h2
                id="admin-upcoming-events-heading"
                className="font-display text-3xl tracking-wider text-white"
              >
                Upcoming Events Schedule
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Displaying upcoming events returned by the live schedule API (past events are not
                listed).
              </p>
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => void fetchEvents()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-orange-500/50 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
          </div>

          {isLoading ? (
            <div className="p-6" aria-live="polite">
              <div
                role="status"
                className="mb-5 flex items-center gap-3 text-sm font-medium text-zinc-400"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-orange-500 animate-pulse" />
                <span>Loading upcoming events...</span>
              </div>
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-14 w-full rounded-xl border border-white/5 bg-zinc-900/70 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="m-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-5 text-rose-200 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-rose-100">Unable to load upcoming events</p>
                  <p className="mt-1 text-sm text-rose-300">{errorMessage}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void fetchEvents()}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/20 px-4 py-2 text-sm font-semibold text-rose-100 transition-colors hover:bg-rose-500/30 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try Again
              </button>
            </div>
          ) : events.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-orange-500/30 bg-orange-500/10 text-orange-400">
                <Calendar className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="font-display mt-5 text-3xl tracking-wider text-white">
                No Upcoming Events Scheduled
              </h3>
              <p className="mt-2 max-w-md text-sm text-zinc-400">
                Publish your first concert, conference, or championship event to start accepting
                bookings.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-white/10 text-left text-sm">
                <thead className="bg-[#08080c] text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">
                      Code &amp; Event
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Venue
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Category
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Date &amp; Time
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Price
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Seats
                    </th>
                    <th scope="col" className="px-5 py-3.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {events.map((event) => {
                    const isSoldOut = event.availableSeats === 0;
                    return (
                      <tr
                        key={event.id}
                        data-testid={`admin-event-row-${event.id}`}
                        className="transition-colors hover:bg-white/[0.03]"
                      >
                        <td className="px-5 py-4">
                          <p className="font-semibold text-white">{event.name}</p>
                          <span className="mt-1 inline-block rounded border border-white/15 bg-black/50 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-300">
                            {event.eventCode}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-zinc-300">{event.venue}</td>
                        <td className="px-4 py-4">
                          <span className="rounded-full border border-orange-500/35 bg-orange-500/10 px-2.5 py-1 text-xs font-semibold text-orange-300">
                            {event.category}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-zinc-300">
                          {formatEventDate(event.eventDateTime)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 font-bold text-white">
                          ${event.ticketPrice.toFixed(2)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              isSoldOut ? 'text-rose-400' : 'text-emerald-300'
                            }`}
                          >
                            {event.availableSeats}
                            {isSoldOut && (
                              <span className="rounded-full border border-rose-500/40 bg-rose-950/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-300">
                                Sold Out
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveModal({ type: 'addSeats', event })}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-500/10 px-3 py-1.5 text-xs font-bold text-orange-300 transition-colors hover:bg-orange-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 cursor-pointer"
                            >
                              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Add Seats
                            </button>

                            <button
                              type="button"
                              onClick={() => setActiveModal({ type: 'edit', event })}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => setActiveModal({ type: 'delete', event })}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {activeModal?.type === 'create' && (
        <AdminEventFormModal
          mode="create"
          onClose={() => setActiveModal(null)}
          onSuccess={handleMutationSuccess}
        />
      )}

      {activeModal?.type === 'edit' && (
        <AdminEventFormModal
          mode="edit"
          initialEvent={activeModal.event}
          onClose={() => setActiveModal(null)}
          onSuccess={handleMutationSuccess}
        />
      )}

      {activeModal?.type === 'delete' && (
        <AdminDeleteEventModal
          event={activeModal.event}
          onClose={() => setActiveModal(null)}
          onSuccess={handleMutationSuccess}
        />
      )}

      {activeModal?.type === 'addSeats' && (
        <AdminAddSeatsModal
          event={activeModal.event}
          onClose={() => setActiveModal(null)}
          onSuccess={handleMutationSuccess}
        />
      )}
    </main>
  );
}
