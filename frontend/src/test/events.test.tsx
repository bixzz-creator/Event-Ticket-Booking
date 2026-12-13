import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

interface MockEvent {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function seedAuthenticatedUser() {
  localStorage.setItem('eventhub_token', 'test-jwt-token-123');
  localStorage.setItem(
    'eventhub_user',
    JSON.stringify({
      id: 1,
      name: 'Alice Johnson',
      email: 'alice@example.com',
      role: 'user',
    })
  );
}

const sampleEvents: MockEvent[] = [
  {
    id: 1,
    eventCode: 'EVT-MUS-101',
    name: 'Neon Skyline Concert',
    venue: 'Grand Arena',
    category: 'Music',
    eventDateTime: '2027-07-15T19:30:00.000Z',
    ticketPrice: 75,
    availableSeats: 42,
  },
  {
    id: 2,
    eventCode: 'EVT-TECH-202',
    name: 'Future AI Summit',
    venue: 'Metro Convention Center',
    category: 'Technology',
    eventDateTime: '2027-08-20T09:00:00.000Z',
    ticketPrice: 180,
    availableSeats: 0,
  },
  {
    id: 3,
    eventCode: 'EVT-SPT-303',
    name: 'Midnight Championship Match',
    venue: 'National Stadium',
    category: 'Sports',
    eventDateTime: '2020-05-10T18:00:00.000Z',
    ticketPrice: 55,
    availableSeats: 15,
  },
];

describe('EventHub Event Dashboard (/events)', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let listFactory: () => Response | Promise<Response> = () => createJsonResponse({ events: [] });
  let searchFactory: () => Response | Promise<Response> = () => createJsonResponse({ events: [] });

  function voidDiscoveryResponse(url: string): Response | null {
    if (url.includes('/api/discovery/feeds')) {
      return createJsonResponse({
        featured: [],
        trending: [],
        popular: [],
        upcoming: [],
        recommended: [],
        free: [],
      });
    }
    if (url.includes('/api/discovery/cities')) {
      return createJsonResponse({ cities: [] });
    }
    if (url.includes('/api/discovery/suggestions')) {
      return createJsonResponse({ suggestions: [] });
    }
    if (url.includes('/api/me/')) {
      return createJsonResponse({ items: [] });
    }
    if (url.includes('/api/events/browse')) {
      return createJsonResponse({ items: [], page: 1, pageSize: 12, total: 0, hasMore: false });
    }
    return null;
  }

  function installEventsFetchMock(options?: {
    list?: () => Response | Promise<Response>;
    search?: () => Response | Promise<Response>;
    listBody?: unknown;
    searchBody?: unknown;
    listStatus?: number;
  }) {
    if (options?.list) {
      listFactory = options.list;
    } else if (options?.listBody !== undefined) {
      const body = options.listBody;
      const status = options.listStatus ?? 200;
      listFactory = () => createJsonResponse(body, status);
    } else {
      listFactory = () => createJsonResponse({ events: sampleEvents });
    }

    if (options?.search) {
      searchFactory = options.search;
    } else if (options?.searchBody !== undefined) {
      const body = options.searchBody;
      searchFactory = () => createJsonResponse(body);
    } else {
      searchFactory = listFactory;
    }

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      const discovery = voidDiscoveryResponse(url);
      if (discovery) {
        return discovery;
      }
      if (url.includes('/api/events/search')) {
        return searchFactory();
      }
      if (url === '/api/events' || url.endsWith('/api/events')) {
        return listFactory();
      }
      return createJsonResponse({ error: `Unexpected assessment URL: ${url}` }, 500);
    });
  }

  function countAssessmentCalls() {
    return fetchMock.mock.calls.filter(([url]) => {
      const value = String(url);
      return (
        (value === '/api/events' ||
          value.endsWith('/api/events') ||
          value.includes('/api/events/search')) &&
        !value.includes('/api/events/browse')
      );
    }).length;
  }

  beforeEach(() => {
    localStorage.clear();
    seedAuthenticatedUser();
    fetchMock.mockReset();
    listFactory = () => createJsonResponse({ events: [] });
    searchFactory = () => createJsonResponse({ events: [] });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderEventsPage() {
    return render(
      <MemoryRouter initialEntries={['/events']}>
        <AppRoutes />
      </MemoryRouter>
    );
  }

  describe('loading, upcoming events, event details, and JWT authorization', () => {
    it('shows a loading state while fetching upcoming events', async () => {
      let resolveFetch!: (value: Response) => void;
      installEventsFetchMock({
        list: () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      });

      renderEventsPage();

      expect(screen.getByRole('status')).toHaveTextContent(/loading events/i);

      resolveFetch(createJsonResponse({ events: sampleEvents }));

      expect(await screen.findByText('Neon Skyline Concert')).toBeInTheDocument();
    });

    it('fetches upcoming events with the JWT Authorization header and displays full event details', async () => {
      installEventsFetchMock({ listBody: { events: [sampleEvents[0]] } });

      renderEventsPage();

      expect(await screen.findByText('Neon Skyline Concert')).toBeInTheDocument();
      expect(screen.getByText('EVT-MUS-101')).toBeInTheDocument();
      expect(screen.getByText(/Grand Arena/i)).toBeInTheDocument();
      expect(screen.getByText('Music')).toBeInTheDocument();
      expect(screen.getByText(/₹75\.00/)).toBeInTheDocument();
      expect(screen.getByText(/42 seats left/i)).toBeInTheDocument();

      expect(fetchMock).toHaveBeenCalledWith(
        '/api/events',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer test-jwt-token-123',
          }),
        })
      );
    });

    it('displays an empty state when no upcoming events match', async () => {
      installEventsFetchMock({ listBody: { events: [] } });

      renderEventsPage();

      expect(
        await screen.findByRole('heading', { name: /no upcoming events/i })
      ).toBeInTheDocument();
      expect(screen.getByText(/try adjusting or clearing your search filters/i)).toBeInTheDocument();
    });

    it('displays an error alert when the events API fails', async () => {
      installEventsFetchMock({
        listBody: { error: 'Failed to load events from server' },
        listStatus: 500,
      });

      renderEventsPage();

      expect(await screen.findByRole('alert')).toHaveTextContent(
        /failed to load events from server/i
      );
    });
  });

  describe('search and filter controls', () => {
    it('searches by event name and venue and includes JWT token in search request', async () => {
      const user = userEvent.setup();
      installEventsFetchMock({
        listBody: { events: sampleEvents },
        searchBody: { events: [sampleEvents[0]] },
      });

      renderEventsPage();
      await screen.findByText('Neon Skyline Concert');

      await user.type(screen.getByLabelText(/event name/i), 'Neon');
      await user.type(screen.getByLabelText(/venue/i), 'Grand Arena');
      await user.click(screen.getByRole('button', { name: /apply filters|search/i }));

      await waitFor(() => {
        expect(countAssessmentCalls()).toBeGreaterThanOrEqual(2);
      });

      const searchCall = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/api/events/search?')
      );
      expect(searchCall).toBeTruthy();
      const [calledUrl, calledOptions] = searchCall!;
      expect(String(calledUrl)).toContain('/api/events/search?');
      expect(String(calledUrl)).toContain('name=Neon');
      expect(String(calledUrl)).toContain('venue=Grand+Arena');
      expect(calledOptions?.headers).toEqual(
        expect.objectContaining({
          Authorization: 'Bearer test-jwt-token-123',
        })
      );
    });

    it('filters by category', async () => {
      const user = userEvent.setup();
      installEventsFetchMock({
        listBody: { events: sampleEvents },
        searchBody: { events: [sampleEvents[1]] },
      });

      renderEventsPage();
      await screen.findByText('Neon Skyline Concert');

      await user.selectOptions(screen.getByLabelText(/category/i), 'Technology');
      await user.click(screen.getByRole('button', { name: /apply filters|search/i }));

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(([url]) => String(url).includes('category=Technology'))
        ).toBe(true);
      });

      expect(await screen.findByText('Future AI Summit')).toBeInTheDocument();
    });

    it('filters by date range (startDate and endDate)', async () => {
      const user = userEvent.setup();
      installEventsFetchMock({
        listBody: { events: sampleEvents },
        searchBody: { events: [sampleEvents[0]] },
      });

      renderEventsPage();
      await screen.findByText('Neon Skyline Concert');

      await user.type(screen.getByLabelText(/start date/i), '2027-07-01');
      await user.type(screen.getByLabelText(/end date/i), '2027-07-31');
      await user.click(screen.getByRole('button', { name: /apply filters|search/i }));

      await waitFor(() => {
        const searchUrl = fetchMock.mock.calls.find(([url]) =>
          String(url).includes('/api/events/search?')
        )?.[0];
        expect(String(searchUrl)).toContain('startDate=2027-06-30T18%3A30%3A00.000Z');
        expect(String(searchUrl)).toContain('endDate=2027-07-31T18%3A29%3A59.999Z');
      });
    });

    it('filters by price range (minPrice and maxPrice)', async () => {
      const user = userEvent.setup();
      installEventsFetchMock({
        listBody: { events: sampleEvents },
        searchBody: { events: [sampleEvents[0]] },
      });

      renderEventsPage();
      await screen.findByText('Neon Skyline Concert');

      await user.type(screen.getByLabelText(/min price/i), '50');
      await user.type(screen.getByLabelText(/max price/i), '100');
      await user.click(screen.getByRole('button', { name: /apply filters|search/i }));

      await waitFor(() => {
        const searchUrl = fetchMock.mock.calls.find(([url]) =>
          String(url).includes('/api/events/search?')
        )?.[0];
        expect(String(searchUrl)).toContain('minPrice=50');
        expect(String(searchUrl)).toContain('maxPrice=100');
      });
    });

    it('combines multiple filters together and clears all filters on reset', async () => {
      const user = userEvent.setup();
      installEventsFetchMock({
        listBody: { events: sampleEvents },
        searchBody: { events: [sampleEvents[0]] },
      });

      renderEventsPage();
      await screen.findByText('Neon Skyline Concert');

      await user.type(screen.getByLabelText(/event name/i), 'Skyline');
      await user.type(screen.getByLabelText(/venue/i), 'Arena');
      await user.selectOptions(screen.getByLabelText(/category/i), 'Music');
      await user.type(screen.getByLabelText(/start date/i), '2027-07-01');
      await user.type(screen.getByLabelText(/end date/i), '2027-08-01');
      await user.type(screen.getByLabelText(/min price/i), '40');
      await user.type(screen.getByLabelText(/max price/i), '90');
      await user.click(screen.getByRole('button', { name: /apply filters|search/i }));

      await waitFor(() => {
        const searchUrl = fetchMock.mock.calls.find(([url]) =>
          String(url).includes('/api/events/search?')
        )?.[0];
        expect(String(searchUrl)).toContain('name=Skyline');
        expect(String(searchUrl)).toContain('venue=Arena');
        expect(String(searchUrl)).toContain('category=Music');
        expect(String(searchUrl)).toContain('startDate=2027-06-30T18%3A30%3A00.000Z');
        expect(String(searchUrl)).toContain('endDate=2027-08-01T18%3A29%3A59.999Z');
        expect(String(searchUrl)).toContain('minPrice=40');
        expect(String(searchUrl)).toContain('maxPrice=90');
      });

      const listCallsBeforeClear = fetchMock.mock.calls.filter(
        ([url]) => String(url) === '/api/events'
      ).length;

      await user.click(screen.getByRole('button', { name: /clear filters/i }));

      await waitFor(() => {
        const listCalls = fetchMock.mock.calls.filter(([url]) => String(url) === '/api/events');
        expect(listCalls.length).toBeGreaterThan(listCallsBeforeClear);
      });

      expect(screen.getByLabelText(/event name/i)).toHaveValue('');
      expect(screen.getByLabelText(/venue/i)).toHaveValue('');
      expect(screen.getByLabelText(/category/i)).toHaveValue('');
      expect(screen.getByLabelText(/min price/i)).toHaveValue(null);
      expect(screen.getByLabelText(/max price/i)).toHaveValue(null);
    });
  });

  describe('cinematic hero slider controls', () => {
    it('supports next/previous slide navigation, slide indicators, and pause/resume autoplay', async () => {
      const user = userEvent.setup();
      installEventsFetchMock({ listBody: { events: sampleEvents } });

      renderEventsPage();
      await screen.findByText('Neon Skyline Concert');

      const heroRegion = screen.getByRole('region', { name: /featured events slider/i });
      const slide1Indicator = within(heroRegion).getByRole('button', { name: /go to slide 1/i });
      const slide2Indicator = within(heroRegion).getByRole('button', { name: /go to slide 2/i });

      expect(slide1Indicator).toHaveAttribute('aria-current', 'true');

      await user.click(within(heroRegion).getByRole('button', { name: /next slide/i }));
      expect(slide2Indicator).toHaveAttribute('aria-current', 'true');

      await user.click(within(heroRegion).getByRole('button', { name: /previous slide/i }));
      expect(slide1Indicator).toHaveAttribute('aria-current', 'true');

      await user.click(slide2Indicator);
      expect(slide2Indicator).toHaveAttribute('aria-current', 'true');

      const pauseButton = within(heroRegion).getByRole('button', { name: /pause slides/i });
      await user.click(pauseButton);
      expect(
        within(heroRegion).getByRole('button', { name: /play slides|resume slides/i })
      ).toBeInTheDocument();
    });
  });

  describe('booking button availability states', () => {
    it('enables booking for upcoming available events and disables booking for sold-out and started events', async () => {
      installEventsFetchMock({ listBody: { events: sampleEvents } });

      renderEventsPage();
      await screen.findByText('Neon Skyline Concert');

      const availableCard = screen.getByTestId('event-card-1');
      const soldOutCard = screen.getByTestId('event-card-2');
      const startedCard = screen.getByTestId('event-card-3');

      expect(within(availableCard).getByRole('button', { name: /book tickets/i })).toBeEnabled();

      expect(within(soldOutCard).getByText(/sold out/i)).toBeInTheDocument();
      expect(
        within(soldOutCard).getByRole('button', { name: /sold out|book tickets/i })
      ).toBeDisabled();

      expect(within(startedCard).getByText(/event started/i)).toBeInTheDocument();
      expect(
        within(startedCard).getByRole('button', { name: /event started|book tickets/i })
      ).toBeDisabled();
    });
  });
});
