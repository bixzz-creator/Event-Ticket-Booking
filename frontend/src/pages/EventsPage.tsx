import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CalendarX2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BookingModal } from '../components/BookingModal';
import { EventCard } from '../components/EventCard';
import { EventFilters } from '../components/EventFilters';
import { EventSkeletonGrid } from '../components/EventSkeletonGrid';
import { HeroSlider } from '../components/HeroSlider';
import { getErrorMessage } from '../services/api';
import { getUpcomingEventsApi, searchEventsApi } from '../services/eventsApi';
import { EventItem, EventSearchQuery, EventsResponse } from '../types/event';

const EMPTY_FILTERS: EventSearchQuery = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

function hasAnyFilterValue(query: EventSearchQuery): boolean {
  return Object.values(query).some((value) => Boolean(value?.trim()));
}

function validateFilterRanges(query: EventSearchQuery): string | null {
  const start = query.startDate?.trim();
  const end = query.endDate?.trim();
  if (start && end && start > end) {
    return 'Start date cannot be after end date.';
  }

  const minRaw = query.minPrice?.trim();
  const maxRaw = query.maxPrice?.trim();
  if (minRaw && maxRaw) {
    const min = Number(minRaw);
    const max = Number(maxRaw);
    if (Number.isFinite(min) && Number.isFinite(max) && min > max) {
      return 'Minimum price cannot be greater than maximum price.';
    }
  }

  return null;
}

export function EventsPage() {
  const prefersReducedMotion = useReducedMotion();
  const eventsSectionRef = useRef<HTMLDivElement | null>(null);
  const requestIdRef = useRef(0);
  const appliedFiltersRef = useRef<EventSearchQuery | null>(null);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<EventSearchQuery>(EMPTY_FILTERS);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);

  const runEventsRequest = useCallback(
    async (
      fetcher: () => Promise<EventsResponse>,
      fallbackError: string,
      options?: { silent?: boolean }
    ) => {
      const currentRequestId = ++requestIdRef.current;
      if (!options?.silent) {
        setIsLoading(true);
        setErrorMessage('');
      }

      try {
        const data = await fetcher();
        if (currentRequestId === requestIdRef.current) {
          setEvents(data.events);
        }
      } catch (error) {
        if (options?.silent) {
          throw error;
        }
        if (currentRequestId === requestIdRef.current) {
          setErrorMessage(getErrorMessage(error, fallbackError));
          setEvents([]);
        }
      } finally {
        if (currentRequestId === requestIdRef.current && !options?.silent) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  const loadUpcomingEvents = useCallback(async () => {
    appliedFiltersRef.current = null;
    await runEventsRequest(getUpcomingEventsApi, 'Failed to load upcoming events.');
  }, [runEventsRequest]);

  useEffect(() => {
    void loadUpcomingEvents();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadUpcomingEvents]);

  async function handleApplyFilters() {
    const rangeError = validateFilterRanges(filters);
    if (rangeError) {
      setErrorMessage(rangeError);
      return;
    }

    const active = hasAnyFilterValue(filters);
    const snapshot = active ? { ...filters } : null;
    appliedFiltersRef.current = snapshot;

    await runEventsRequest(
      () => (snapshot ? searchEventsApi(snapshot) : getUpcomingEventsApi()),
      'Failed to search events.'
    );
  }

  async function handleClearFilters() {
    const needsReset =
      hasAnyFilterValue(filters) || appliedFiltersRef.current !== null || Boolean(errorMessage);
    setFilters(EMPTY_FILTERS);

    if (!needsReset) {
      return;
    }

    await loadUpcomingEvents();
  }

  const refreshEventsAfterBooking = useCallback(async () => {
    const activeSnapshot = appliedFiltersRef.current;
    await runEventsRequest(
      () => (activeSnapshot ? searchEventsApi(activeSnapshot) : getUpcomingEventsApi()),
      'Failed to refresh events.',
      { silent: true }
    );
  }, [runEventsRequest]);

  function scrollToEvents() {
    eventsSectionRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }

  return (
    <main className="min-h-screen bg-[#050507] text-zinc-100">
      <HeroSlider onExploreClick={scrollToEvents} />

      <div
        ref={eventsSectionRef}
        className="mx-auto max-w-7xl space-y-10 px-4 py-12 sm:px-6 lg:px-8"
      >
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        >
          <EventFilters
            filters={filters}
            onChange={setFilters}
            onApply={handleApplyFilters}
            onClear={handleClearFilters}
            isLoading={isLoading}
          />
        </motion.div>

        <section aria-labelledby="upcoming-events-heading" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
                Live Lineup
              </p>
              <h1
                id="upcoming-events-heading"
                className="font-display mt-1 text-4xl tracking-wider text-white sm:text-5xl"
              >
                Upcoming Events
              </h1>
            </div>

            {!isLoading && !errorMessage && (
              <p className="text-sm font-medium text-zinc-400">
                Showing <span className="font-bold text-white">{events.length}</span>{' '}
                {events.length === 1 ? 'event' : 'events'}
              </p>
            )}
          </div>

          {isLoading ? (
            <EventSkeletonGrid />
          ) : errorMessage ? (
            <div
              role="alert"
              className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-6 text-rose-200 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-rose-100">Unable to load events</p>
                  <p className="mt-1 text-sm text-rose-300">{errorMessage}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={appliedFiltersRef.current ? handleApplyFilters : loadUpcomingEvents}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/20 px-4 py-2 text-sm font-semibold text-rose-100 transition-colors hover:bg-rose-500/30 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try Again
              </button>
            </div>
          ) : events.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0c0c11] px-6 py-16 text-center">
              <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-orange-500/30 bg-orange-500/10 text-orange-400">
                <CalendarX2 className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="font-display mt-5 text-3xl tracking-wider text-white">
                No Upcoming Events Found
              </h2>
              <p className="mt-2 max-w-md text-sm text-zinc-400">
                Try adjusting or clearing your search filters to explore all live concerts, summits, and shows.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event, index) => (
                <EventCard
                  key={event.id}
                  event={event}
                  index={index}
                  onBookClick={(chosenEvent) => setSelectedEvent(chosenEvent)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {selectedEvent && (
        <BookingModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onBookingSuccess={refreshEventsAfterBooking}
        />
      )}
    </main>
  );
}
