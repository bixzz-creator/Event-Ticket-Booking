import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CalendarX2, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookingModal } from '../components/BookingModal';
import { Button } from '../components/Button';
import { DiscoveryRail } from '../components/DiscoveryRail';
import { DisplayHeading } from '../components/DisplayHeading';
import { EventCard } from '../components/EventCard';
import { EventFilters } from '../components/EventFilters';
import { EventSkeletonGrid } from '../components/EventSkeletonGrid';
import { HeroSlider } from '../components/HeroSlider';
import { ToastNotification } from '../components/ToastNotification';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import {
  addSearchHistoryApi,
  addWishlistApi,
  browseEventsApi,
  clearSearchHistoryApi,
  getDiscoveryCitiesApi,
  getDiscoveryFeedsApi,
  getSearchHistoryApi,
  getSearchSuggestionsApi,
  getWishlistApi,
  removeWishlistApi,
} from '../services/discoveryApi';
import { getUpcomingEventsApi, searchEventsApi } from '../services/eventsApi';
import { getEventSeatsApi } from '../services/seatingApi';
import {
  BrowseResponse,
  DiscoveryEvent,
  DiscoveryFeeds,
  DiscoverySort,
  SearchHistoryItem,
} from '../types/discovery';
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

const EMPTY_FEEDS: DiscoveryFeeds = {
  featured: [],
  trending: [],
  popular: [],
  upcoming: [],
  recommended: [],
  free: [],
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

function discoveryToEventItem(event: DiscoveryEvent): EventItem {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    eventDateTime: event.eventDateTime,
    ticketPrice: event.ticketPrice,
    availableSeats: event.availableSeats,
  };
}

export function EventsPage() {
  const prefersReducedMotion = useReducedMotion();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const locationState = (location.state ?? null) as EventsLocationState | null;

  const eventsSectionRef = useRef<HTMLDivElement | null>(null);
  const requestIdRef = useRef(0);
  const appliedFiltersRef = useRef<EventSearchQuery | null>(null);
  const suggestionTimerRef = useRef<number | null>(null);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [browseResult, setBrowseResult] = useState<BrowseResponse | null>(null);
  const [useBrowseGrid, setUseBrowseGrid] = useState(false);
  const [feeds, setFeeds] = useState<DiscoveryFeeds>(EMPTY_FEEDS);
  const [cities, setCities] = useState<string[]>([]);
  const [selectedCity, setSelectedCity] = useState('');
  const [sort, setSort] = useState<DiscoverySort>('date_asc');
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<Set<number>>(new Set());
  const [filters, setFilters] = useState<EventSearchQuery>(EMPTY_FILTERS);
  const [isLoading, setIsLoading] = useState(true);
  const [isBrowseLoading, setIsBrowseLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [welcomeToast, setWelcomeToast] = useState<string | null>(() =>
    locationState?.justLoggedIn && user?.name
      ? `Welcome back, ${user.name}. Ready for your next live event?`
      : null
  );

  const handleBookClick = useCallback(
    async (event: EventItem) => {
      if (event.seatingMode === 'reserved') {
        navigate(`/events/${event.id}/select-seats`);
        return;
      }

      if (event.seatingMode === 'ga') {
        setSelectedEvent(event);
        return;
      }

      try {
        const layout = await getEventSeatsApi(event.id);
        if (layout.seatingMode === 'reserved' && layout.seats.length > 0) {
          navigate(`/events/${event.id}/select-seats`);
          return;
        }
      } catch {
        // Fall back to the original GA booking modal.
      }

      setSelectedEvent(event);
    },
    [navigate]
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
          setEvents(Array.isArray(data.events) ? data.events : []);
          setUseBrowseGrid(false);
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

  const loadDiscoveryExtras = useCallback(async () => {
    try {
      const [feedsData, citiesData, wishlistData, historyData] = await Promise.all([
        getDiscoveryFeedsApi(),
        getDiscoveryCitiesApi(),
        getWishlistApi(),
        getSearchHistoryApi(),
      ]);
      setFeeds(feedsData);
      setCities(citiesData.cities);
      setWishlistIds(new Set(wishlistData.items.map((item) => item.id)));
      setSearchHistory(historyData.items);
    } catch {
      // Discovery rails are additive; assessment list still loads independently.
    }
  }, []);

  const loadBrowse = useCallback(
    async (page = 1, append = false) => {
      setIsBrowseLoading(true);
      try {
        const result = await browseEventsApi({
          city: selectedCity || undefined,
          category: filters.category || undefined,
          q: searchQuery || undefined,
          minPrice: filters.minPrice || undefined,
          maxPrice: filters.maxPrice || undefined,
          sort,
          page,
          pageSize: 12,
        });
        setBrowseResult((prev) =>
          append && prev
            ? {
                ...result,
                items: [...prev.items, ...result.items],
              }
            : result
        );
        setUseBrowseGrid(true);
        setErrorMessage('');
      } catch (error) {
        setErrorMessage(getErrorMessage(error, 'Failed to browse events.'));
      } finally {
        setIsBrowseLoading(false);
        setIsLoading(false);
      }
    },
    [filters.category, filters.maxPrice, filters.minPrice, searchQuery, selectedCity, sort]
  );

  useEffect(() => {
    void loadUpcomingEvents();
    void loadDiscoveryExtras();
    return () => {
      requestIdRef.current += 1;
      if (suggestionTimerRef.current) {
        window.clearTimeout(suggestionTimerRef.current);
      }
    };
  }, [loadDiscoveryExtras, loadUpcomingEvents]);

  useEffect(() => {
    if (!selectedCity && sort === 'date_asc' && !searchQuery.trim()) {
      return;
    }
    void loadBrowse(1, false);
    // Intentionally depend on control values only to avoid fetch loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCity, sort, searchQuery]);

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
    setSelectedCity('');
    setSort('date_asc');
    setSearchQuery('');
    setSuggestions([]);
    setUseBrowseGrid(false);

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
    void loadDiscoveryExtras();
    if (useBrowseGrid) {
      void loadBrowse(1, false);
    }
  }, [loadBrowse, loadDiscoveryExtras, runEventsRequest, useBrowseGrid]);

  function scrollToEvents() {
    eventsSectionRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }

  function handleSearchInput(value: string) {
    setSearchQuery(value);
    if (suggestionTimerRef.current) {
      window.clearTimeout(suggestionTimerRef.current);
    }
    suggestionTimerRef.current = window.setTimeout(() => {
      void (async () => {
        if (!value.trim()) {
          setSuggestions([]);
          return;
        }
        try {
          const result = await getSearchSuggestionsApi(value.trim());
          setSuggestions(result.suggestions);
        } catch {
          setSuggestions([]);
        }
      })();
    }, 200);
  }

  async function commitSearch(query: string) {
    const trimmed = query.trim();
    setSearchQuery(trimmed);
    setSuggestions([]);
    if (trimmed) {
      try {
        await addSearchHistoryApi(trimmed);
        const history = await getSearchHistoryApi();
        setSearchHistory(history.items);
      } catch {
        // Non-blocking
      }
    }
    await loadBrowse(1, false);
  }

  async function handleClearHistory() {
    try {
      await clearSearchHistoryApi();
      setSearchHistory([]);
    } catch {
      // Non-blocking
    }
  }

  async function handleToggleWishlist(event: DiscoveryEvent) {
    const exists = wishlistIds.has(event.id);
    try {
      if (exists) {
        await removeWishlistApi(event.id);
        setWishlistIds((prev) => {
          const next = new Set(prev);
          next.delete(event.id);
          return next;
        });
      } else {
        await addWishlistApi(event.id);
        setWishlistIds((prev) => new Set(prev).add(event.id));
      }
    } catch {
      // Keep previous wishlist state on failure
    }
  }

  const gridEvents = useMemo(() => {
    if (useBrowseGrid && browseResult) {
      return browseResult.items.map(discoveryToEventItem);
    }
    return events;
  }, [browseResult, events, useBrowseGrid]);

  const showLimitedFreeOnLegacy = useBrowseGrid;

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
        <DiscoveryRail
          title="Featured"
          highlight="Picks"
          events={feeds.featured}
          wishlistIds={wishlistIds}
          onToggleWishlist={handleToggleWishlist}
          onBookClick={(event) => void handleBookClick(event)}
        />
        <DiscoveryRail
          title="Trending"
          highlight="Now"
          events={feeds.trending}
          wishlistIds={wishlistIds}
          onToggleWishlist={handleToggleWishlist}
          onBookClick={(event) => void handleBookClick(event)}
        />
        <DiscoveryRail
          title="Recommended"
          highlight="For You"
          events={feeds.recommended}
          wishlistIds={wishlistIds}
          onToggleWishlist={handleToggleWishlist}
          onBookClick={(event) => void handleBookClick(event)}
        />

        <section className="surface-card space-y-4 p-4 sm:p-6" aria-label="Discovery controls">
          <div className="grid gap-4 md:grid-cols-[1.4fr_1fr_1fr]">
            <div className="relative">
              <label htmlFor="discovery-search" className="mb-1.5 block text-xs font-semibold">
                Search events
              </label>
              <input
                id="discovery-search"
                value={searchQuery}
                onChange={(event) => handleSearchInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void commitSearch(searchQuery);
                  }
                }}
                placeholder="Search concerts, comedy, cities..."
                className="h-11 w-full rounded-[5px] border-[1.5px] border-[#121316]/28 bg-[#F7F3EC]/70 px-3.5 text-sm focus:border-[#0D5C63] focus:outline-none focus:ring-2 focus:ring-[#0D5C63]/15"
              />
              {suggestions.length > 0 && (
                <ul
                  role="listbox"
                  aria-label="Suggestions"
                  className="absolute z-20 mt-1 w-full overflow-hidden rounded-[5px] border-[1.5px] border-[#121316] bg-[#FFFCF7] shadow-[4px_4px_0_#121316]"
                >
                  {suggestions.map((suggestion) => (
                    <li key={suggestion}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm hover:bg-[#EFEAE0]"
                        onClick={() => void commitSearch(suggestion)}
                      >
                        {suggestion}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <label htmlFor="discovery-city" className="mb-1.5 block text-xs font-semibold">
                City
              </label>
              <select
                id="discovery-city"
                value={selectedCity}
                onChange={(event) => setSelectedCity(event.target.value)}
                className="h-11 w-full rounded-[5px] border-[1.5px] border-[#121316]/28 bg-[#FFFCF7] px-3 text-sm"
              >
                <option value="">All cities</option>
                {cities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="discovery-sort" className="mb-1.5 block text-xs font-semibold">
                Sort
              </label>
              <select
                id="discovery-sort"
                value={sort}
                onChange={(event) => setSort(event.target.value as DiscoverySort)}
                className="h-11 w-full rounded-[5px] border-[1.5px] border-[#121316]/28 bg-[#FFFCF7] px-3 text-sm"
              >
                <option value="date_asc">Date (soonest)</option>
                <option value="date_desc">Date (latest)</option>
                <option value="price_asc">Price (low to high)</option>
                <option value="price_desc">Price (high to low)</option>
                <option value="popularity">Popularity</option>
              </select>
            </div>
          </div>

          {searchHistory.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-[#555861]">Recent searches:</p>
              {searchHistory.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="rounded-[4px] border border-[#121316]/2 bg-[#F7F3EC] px-2 py-1 text-xs"
                  onClick={() => void commitSearch(item.query)}
                >
                  {item.query}
                </button>
              ))}
              <button
                type="button"
                aria-label="Clear search history"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C]"
                onClick={() => void handleClearHistory()}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Clear search history
              </button>
            </div>
          )}
        </section>

        <EventFilters
          filters={filters}
          onChange={setFilters}
          onApply={handleApplyFilters}
          onClear={handleClearFilters}
          onQuickCategory={handleQuickCategory}
          isLoading={isLoading || isBrowseLoading}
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
                {useBrowseGrid && browseResult
                  ? `${browseResult.total} ${browseResult.total === 1 ? 'event' : 'events'} available`
                  : `${events?.length ?? 0} ${(events?.length ?? 0) === 1 ? 'event' : 'events'} available`}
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
                onClick={
                  useBrowseGrid
                    ? () => void loadBrowse(1, false)
                    : appliedFiltersRef.current
                      ? handleApplyFilters
                      : loadUpcomingEvents
                }
                className="shrink-0"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try Again
              </Button>
            </div>
          ) : gridEvents.length === 0 ? (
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
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                {useBrowseGrid && browseResult
                  ? browseResult.items.map((event, index) => (
                      <div key={event.id} className="relative">
                        {(event.isFree || event.isLimitedAvailability || event.isSoldOut) && (
                          <div className="absolute left-3 top-3 z-10 flex gap-1">
                            {event.isFree && (
                              <span className="rounded-[4px] bg-[#0D5C63] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                                Free
                              </span>
                            )}
                            {event.isLimitedAvailability && !event.isSoldOut && (
                              <span className="rounded-[4px] bg-[#B45309] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                                Limited
                              </span>
                            )}
                          </div>
                        )}
                        <EventCard
                          event={discoveryToEventItem(event)}
                          index={index}
                          onBookClick={(chosenEvent) => void handleBookClick(chosenEvent)}
                        />
                      </div>
                    ))
                  : events.map((event, index) => (
                      <EventCard
                        key={event.id}
                        event={event}
                        index={index}
                        onBookClick={(chosenEvent) => void handleBookClick(chosenEvent)}
                      />
                    ))}
              </div>

              {useBrowseGrid && browseResult?.hasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    variant="secondary"
                    disabled={isBrowseLoading}
                    onClick={() => void loadBrowse(browseResult.page + 1, true)}
                  >
                    {isBrowseLoading ? 'Loading…' : 'Load more'}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>

        {!showLimitedFreeOnLegacy && feeds.free.length > 0 && (
          <DiscoveryRail
            title="Free"
            highlight="Entry"
            events={feeds.free}
            wishlistIds={wishlistIds}
            onToggleWishlist={handleToggleWishlist}
            onBookClick={(event) => void handleBookClick(event)}
          />
        )}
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
