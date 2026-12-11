import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CalendarX2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BookingModal } from '../components/BookingModal';
import { Button } from '../components/Button';
import { DisplayHeading } from '../components/DisplayHeading';
import { EventCard } from '../components/EventCard';
import { EventFilters } from '../components/EventFilters';
import { EventSkeletonGrid } from '../components/EventSkeletonGrid';
import { HeroSlider } from '../components/HeroSlider';
import { ToastNotification } from '../components/ToastNotification';
import { useAuth } from '../context/AuthContext';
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

interface EventsLocationState {
  justLoggedIn?: boolean;
}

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
  const { user } = useAuth();
  const location = useLocation();
  const locationState = (location.state ?? null) as EventsLocationState | null;

  const eventsSectionRef = useRef<HTMLDivElement | null>(null);
  const requestIdRef = useRef(0);
  const appliedFiltersRef = useRef<EventSearchQuery | null>(null);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<EventSearchQuery>(EMPTY_FILTERS);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [welcomeToast, setWelcomeToast] = useState<string | null>(() =>
    locationState?.justLoggedIn && user?.name
      ? `Welcome back, ${user.name}. Ready for your next live event?`
      : null
  );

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

  async function applyQuery(nextQuery: EventSearchQuery) {
    const rangeError = validateFilterRanges(nextQuery);
    if (rangeError) {
      setErrorMessage(rangeError);
      return;
    }

    const active = hasAnyFilterValue(nextQuery);
    const snapshot = active ? { ...nextQuery } : null;
    appliedFiltersRef.current = snapshot;

    await runEventsRequest(
      () => (snapshot ? searchEventsApi(snapshot) : getUpcomingEventsApi()),
      'Failed to search events.'
    );
  }

  async function handleApplyFilters() {
    await applyQuery(filters);
  }

  async function handleQuickCategory(category: string) {
    const nextFilters = { ...filters, category };
    setFilters(nextFilters);
    await applyQuery(nextFilters);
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
    <main className="min-h-screen bg-[#F7F3EC] text-[#121316]">
      <ToastNotification
        message={welcomeToast}
        onDismiss={() => setWelcomeToast(null)}
        durationMs={4500}
      />

      <HeroSlider onExploreClick={scrollToEvents} />

      <div
        ref={eventsSectionRef}
        className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6 sm:py-12 lg:px-8"
      >
        <EventFilters
          filters={filters}
          onChange={setFilters}
          onApply={handleApplyFilters}
          onClear={handleClearFilters}
          onQuickCategory={handleQuickCategory}
          isLoading={isLoading}
        />

        <section aria-labelledby="upcoming-events-heading" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#121316]/12 pb-4">
            <div>
              <p className="text-xs font-semibold text-[#0D5C63]">Curated Lineup</p>
              <DisplayHeading
                as="h1"
                id="upcoming-events-heading"
                size="page"
                highlight="Events"
                className="mt-1"
              >
                Upcoming
              </DisplayHeading>
            </div>

            {!isLoading && !errorMessage && (
              <p className="rounded-[5px] border-[1.5px] border-[#121316]/20 bg-[#FFFCF7] px-3.5 py-1.5 text-xs font-semibold tabular-nums text-[#555861]">
                {events.length} {events.length === 1 ? 'event' : 'events'} available
              </p>
            )}
          </div>

          {isLoading ? (
            <EventSkeletonGrid />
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
                  <p className="font-semibold text-[#121316]">Unable to load events</p>
                  <p className="mt-1 text-sm text-[#555861]">{errorMessage}</p>
                </div>
              </div>

              <Button
                variant="primary"
                onClick={appliedFiltersRef.current ? handleApplyFilters : loadUpcomingEvents}
                className="shrink-0"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try Again
              </Button>
            </div>
          ) : events.length === 0 ? (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="surface-card flex flex-col items-center justify-center px-5 py-14 text-center sm:px-6 sm:py-16"
            >
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#0D5C63] text-[#FFFCF7]">
                <CalendarX2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <DisplayHeading as="h2" size="section" highlight="Found" className="mt-4">
                No Upcoming Events
              </DisplayHeading>
              <p className="mt-2 max-w-md text-sm text-[#555861]">
                Try adjusting or clearing your search filters to explore concerts, comedy, theater,
                sports, and more.
              </p>
            </motion.div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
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
