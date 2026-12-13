import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Edit3,
  LayoutGrid,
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
import {
  AdminAnalyticsPanel,
  AdminOperationsPanel,
} from '../components/AdminAnalyticsPanels';
import { AdminDeleteEventModal } from '../components/AdminDeleteEventModal';
import { AdminEventFormModal } from '../components/AdminEventFormModal';
import { AdminSeatingModal } from '../components/AdminSeatingModal';
import { Button } from '../components/Button';
import { DisplayHeading } from '../components/DisplayHeading';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { getErrorMessage } from '../services/api';
import { getUpcomingEventsApi } from '../services/eventsApi';
import { EventItem } from '../types/event';
import { formatInr, formatTicketPrice } from '../utils/currency';
import { formatEventDate } from '../utils/dateFormat';

type ActiveModal =
  | { type: 'create' }
  | { type: 'edit'; event: EventItem }
  | { type: 'delete'; event: EventItem }
  | { type: 'addSeats'; event: EventItem }
  | { type: 'seating'; event: EventItem }
  | null;

type AdminTab = 'events' | 'analytics' | 'operations';

export function AdminPage() {
  const prefersReducedMotion = useReducedMotion();
  const isDesktopTable = useMediaQuery('(min-width: 1024px)', true);
  const requestIdRef = useRef(0);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('events');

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
        : `${message} Schedule could not be refreshed automatically — click Refresh to update.`
    );
  }

  const totalUpcomingEvents = events.length;
  const totalAvailableSeats = events.reduce((sum, event) => sum + event.availableSeats, 0);
  const soldOutCount = events.filter((event) => event.availableSeats === 0).length;

  return (
    <main className="min-h-[65vh] bg-[#F7F3EC] text-[#121316]">
      <div className="mx-auto max-w-7xl space-y-6 px-3 py-8 sm:space-y-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Neo-Brutalist Admin Header */}
        <motion.header
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="surface-card-lg flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-8"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D5C63]">
              Event Management
            </p>
            <DisplayHeading as="h1" size="page" highlight="Dashboard" className="mt-1.5">
              Admin
            </DisplayHeading>
            <p className="mt-2.5 text-sm text-[#555861]">
              Create events, inspect live analytics, moderate reviews, and verify tickets.
            </p>
          </div>

          {activeTab === 'events' && (
            <Button
              variant="primary"
              onClick={() => setActiveModal({ type: 'create' })}
              className="w-full shrink-0 sm:w-auto"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Event
            </Button>
          )}
        </motion.header>

        <div
          role="tablist"
          aria-label="Admin dashboard sections"
          className="flex flex-wrap gap-2 border-b-[1.5px] border-[#121316]/15 pb-3"
        >
          {(
            [
              { id: 'events', label: 'Events' },
              { id: 'analytics', label: 'Analytics' },
              { id: 'operations', label: 'Operations' },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-10 rounded-[5px] px-4 text-sm font-semibold transition-colors ${
                  selected
                    ? 'bg-[#0D5C63] text-[#FFFCF7]'
                    : 'border border-[#121316]/20 bg-[#F7F3EC] text-[#121316] hover:bg-[#EFEAE0]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Animated Success Notification */}
        <AnimatePresence>
          {successNotice && (
            <motion.div
              role="status"
              initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="surface-card flex items-center justify-between gap-4 px-4 py-3.5 text-sm font-medium text-[#121316]"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                <span>{successNotice}</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setSuccessNotice('')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-[#555861] transition-colors hover:bg-[#121316]/8 hover:text-[#121316] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {activeTab === 'analytics' && <AdminAnalyticsPanel />}
        {activeTab === 'operations' && <AdminOperationsPanel />}

        {activeTab === 'events' && (
          <>
        {/* Summary KPI Cards */}
        <section
          aria-label="Upcoming event metrics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5"
        >
          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#555861]">
                Upcoming Events
              </p>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#0D5C63]/10 text-[#0D5C63]">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="font-hero mt-3 text-4xl tabular-nums text-[#121316]">
              {isLoading ? '—' : totalUpcomingEvents}
            </p>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#555861]">
                Available Seats
              </p>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#0D5C63]/10 text-[#0D5C63]">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="font-hero mt-3 text-4xl tabular-nums text-[#121316]">
              {isLoading ? '—' : totalAvailableSeats}
            </p>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#555861]">
                Sold-Out Events
              </p>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#FEF2F2] text-[#B91C1C]">
                <Ticket className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="font-hero mt-3 text-4xl tabular-nums text-[#121316]">
              {isLoading ? '—' : soldOutCount}
            </p>
          </div>
        </section>

        {/* Upcoming Events Schedule — Adaptive Cards on Mobile/Tablet (< lg), Table on Laptop/Desktop (lg+) */}
        <section
          aria-labelledby="admin-upcoming-events-heading"
          className="surface-card overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[#121316] bg-[#F7F3EC] px-4 py-4 sm:px-6">
            <div>
              <DisplayHeading
                as="h2"
                id="admin-upcoming-events-heading"
                size="section"
                highlight="Schedule"
              >
                Upcoming Events
              </DisplayHeading>
              <p className="mt-1 text-xs text-[#555861]">
                Showing upcoming events currently scheduled for booking.
              </p>
            </div>

            <Button
              variant="secondary"
              size="sm"
              disabled={isLoading}
              onClick={() => void fetchEvents()}
              className="h-11 px-4 text-xs sm:h-10"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </div>

          {isLoading ? (
            <div className="p-5 sm:p-6" aria-live="polite">
              <div
                role="status"
                className="mb-5 flex items-center gap-2.5 text-sm font-medium text-[#0D5C63]"
              >
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#0D5C63]" />
                <span>Loading upcoming events...</span>
              </div>
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-14 w-full animate-pulse rounded-[5px] bg-[#EFEAE0]"
                  />
                ))}
              </div>
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="m-4 flex flex-col items-start justify-between gap-4 rounded-[5px] border-[1.5px] border-[#B91C1C] bg-[#FEF2F2] p-5 text-[#121316] sm:m-6 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-[#121316]">Unable to load upcoming events</p>
                  <p className="mt-1 text-sm text-[#991B1B]">{errorMessage}</p>
                </div>
              </div>

              <Button variant="primary" onClick={() => void fetchEvents()} className="shrink-0">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try Again
              </Button>
            </div>
          ) : events.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center sm:px-6 sm:py-16">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#0D5C63] text-[#FFFCF7]">
                <Calendar className="h-6 w-6" aria-hidden="true" />
              </div>
              <DisplayHeading as="h3" size="section" highlight="Scheduled" className="mt-4">
                No Upcoming Events
              </DisplayHeading>
              <p className="mt-2 max-w-md text-sm text-[#555861]">
                Create your first concert, conference, or live show to begin accepting bookings.
              </p>
            </div>
          ) : isDesktopTable ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#121316]/12 text-left text-sm">
                <thead className="bg-[#F7F3EC]/85 text-xs font-semibold uppercase tracking-wide text-[#555861]">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">
                      Event &amp; Code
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
                <tbody className="divide-y divide-[#121316]/10">
                  {events.map((event) => {
                    const isSoldOut = event.availableSeats === 0;
                    return (
                      <tr
                        key={event.id}
                        data-testid={`admin-event-row-${event.id}`}
                        className="transition-colors hover:bg-[#F7F3EC]/60"
                      >
                        <td className="px-5 py-4">
                          <p className="heading-card text-lg text-[#121316] break-words">
                            {event.name}
                          </p>
                          <span className="mt-1 inline-block rounded-[5px] border border-[#121316]/15 bg-[#F7F3EC] px-2 py-0.5 text-xs font-medium tabular-nums text-[#555861]">
                            {event.eventCode}
                          </span>
                        </td>
                        <td className="px-4 py-4 font-medium text-[#121316]/80">{event.venue}</td>
                        <td className="px-4 py-4">
                          <span className="inline-block whitespace-nowrap rounded-[5px] bg-[#0D5C63]/10 px-2.5 py-1 text-xs font-semibold text-[#0D5C63]">
                            {event.category}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-xs text-[#555861]">
                          {formatEventDate(event.eventDateTime)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 font-semibold tabular-nums text-[#121316]">
                          {formatInr(event.ticketPrice)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 tabular-nums">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              isSoldOut ? 'text-[#B91C1C]' : 'text-[#0D5C63]'
                            }`}
                          >
                            {event.availableSeats}
                            {isSoldOut && (
                              <span className="rounded-[5px] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                                Sold Out
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => setActiveModal({ type: 'addSeats', event })}
                            >
                              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Add Seats
                            </Button>

                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setActiveModal({ type: 'seating', event })}
                            >
                              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                              Seating
                            </Button>

                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setActiveModal({ type: 'edit', event })}
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              Edit
                            </Button>

                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setActiveModal({ type: 'delete', event })}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* Adaptive Mobile & Tablet Card List (< 1024px) — zero cramped table scrolling */
            <div className="divide-y divide-[#121316]/12">
              {events.map((event) => {
                const isSoldOut = event.availableSeats === 0;
                return (
                  <article
                    key={event.id}
                    data-testid={`admin-event-row-${event.id}`}
                    className="space-y-3.5 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="heading-card text-xl text-[#121316] break-words">
                          {event.name}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="rounded-[5px] border border-[#121316]/15 bg-[#F7F3EC] px-2 py-0.5 text-xs font-medium tabular-nums text-[#555861]">
                            {event.eventCode}
                          </span>
                          <span className="rounded-[5px] bg-[#0D5C63]/10 px-2 py-0.5 text-xs font-semibold text-[#0D5C63]">
                            {event.category}
                          </span>
                        </div>
                      </div>

                      <p className="text-lg font-bold tabular-nums text-[#121316]">
                        {formatTicketPrice(event.ticketPrice)}
                      </p>
                    </div>

                    <dl className="grid grid-cols-1 gap-1.5 text-xs text-[#555861] sm:grid-cols-2">
                      <div>
                        <span className="font-semibold text-[#121316]">Venue: </span>
                        <span>{event.venue}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-[#121316]">Date: </span>
                        <span>{formatEventDate(event.eventDateTime)}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-[#121316]">Seats: </span>
                        <span
                          className={`font-semibold tabular-nums ${
                            isSoldOut ? 'text-[#B91C1C]' : 'text-[#0D5C63]'
                          }`}
                        >
                          {event.availableSeats} {isSoldOut ? '(Sold Out)' : 'available'}
                        </span>
                      </div>
                    </dl>

                    <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                      <Button
                        variant="primary"
                        onClick={() => setActiveModal({ type: 'addSeats', event })}
                        className="h-11 w-full px-3 text-xs"
                      >
                        <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Add Seats
                      </Button>

                      <Button
                        variant="secondary"
                        onClick={() => setActiveModal({ type: 'seating', event })}
                        className="h-11 w-full px-3 text-xs"
                      >
                        <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                        Seating
                      </Button>

                      <Button
                        variant="secondary"
                        onClick={() => setActiveModal({ type: 'edit', event })}
                        className="h-11 w-full px-3 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </Button>

                      <Button
                        variant="danger"
                        onClick={() => setActiveModal({ type: 'delete', event })}
                        className="h-11 w-full px-3 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
          </>
        )}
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

      {activeModal?.type === 'seating' && (
        <AdminSeatingModal
          event={activeModal.event}
          onClose={() => setActiveModal(null)}
          onSuccess={handleMutationSuccess}
        />
      )}
    </main>
  );
}
