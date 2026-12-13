import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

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

const discoveryEvent = {
  id: 11,
  eventCode: 'DISC-1',
  name: 'Mumbai Jazz Night',
  venue: 'NCPA',
  city: 'Mumbai',
  category: 'Music',
  eventDateTime: '2027-09-12T14:00:00.000Z',
  ticketPrice: 1299,
  availableSeats: 8,
  coverImageUrl: null,
  isFeatured: true,
  isSoldOut: false,
  isLimitedAvailability: true,
  isFree: false,
};

const freeEvent = {
  ...discoveryEvent,
  id: 12,
  eventCode: 'FREE-1',
  name: 'Pune Open Mic',
  ticketPrice: 0,
  availableSeats: 40,
  isFeatured: false,
  isLimitedAvailability: false,
  isFree: true,
  city: 'Pune',
};

describe('Event discovery experience (/events)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    seedAuthenticatedUser();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/discovery/feeds')) {
        return createJsonResponse({
          featured: [discoveryEvent],
          trending: [discoveryEvent],
          popular: [discoveryEvent],
          upcoming: [discoveryEvent, freeEvent],
          recommended: [discoveryEvent],
          free: [freeEvent],
        });
      }
      if (url.includes('/api/discovery/cities')) {
        return createJsonResponse({ cities: ['Mumbai', 'Pune', 'Delhi'] });
      }
      if (url.includes('/api/discovery/suggestions')) {
        return createJsonResponse({ suggestions: ['Mumbai Jazz Night'] });
      }
      if (url.includes('/api/me/wishlist')) {
        return createJsonResponse({ items: [] });
      }
      if (url.includes('/api/me/recently-viewed')) {
        return createJsonResponse({ items: [] });
      }
      if (url.includes('/api/me/search-history')) {
        return createJsonResponse({
          items: [{ id: 1, query: 'mumbai music', searchedAt: '2026-12-13T05:00:00.000Z' }],
        });
      }
      if (url.includes('/api/events/browse')) {
        return createJsonResponse({
          items: [discoveryEvent, freeEvent],
          page: 1,
          pageSize: 12,
          total: 2,
          hasMore: false,
        });
      }
      if (url === '/api/events' || url.endsWith('/api/events')) {
        return createJsonResponse({
          events: [
            {
              id: discoveryEvent.id,
              eventCode: discoveryEvent.eventCode,
              name: discoveryEvent.name,
              venue: discoveryEvent.venue,
              category: discoveryEvent.category,
              eventDateTime: discoveryEvent.eventDateTime,
              ticketPrice: discoveryEvent.ticketPrice,
              availableSeats: discoveryEvent.availableSeats,
            },
          ],
        });
      }
      return createJsonResponse({ error: `Unhandled mock URL: ${url}` }, 500);
    });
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

  it('shows featured and trending discovery sections with limited and free badges', async () => {
    renderEventsPage();

    expect(await screen.findByRole('heading', { name: /featured/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /trending/i })).toBeInTheDocument();
    expect(await screen.findAllByText('Mumbai Jazz Night')).not.toHaveLength(0);
    expect(screen.getAllByText(/limited/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/free/i).length).toBeGreaterThan(0);
  });

  it('supports city selection and sorting controls for browse results', async () => {
    const user = userEvent.setup();
    renderEventsPage();

    expect(await screen.findByLabelText(/city/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/city/i), 'Mumbai');
    await user.selectOptions(screen.getByLabelText(/sort/i), 'price_asc');

    await waitFor(() => {
      const browseCall = fetchMock.mock.calls.find(([url]) => {
        const value = String(url);
        return (
          value.includes('/api/events/browse') &&
          value.includes('city=Mumbai') &&
          value.includes('sort=price_asc')
        );
      });
      expect(browseCall).toBeTruthy();
    });
  });

  it('allows toggling an event on the wishlist', async () => {
    const user = userEvent.setup();
    renderEventsPage();

    const wishlistButtons = await screen.findAllByRole('button', { name: /add to wishlist/i });
    expect(wishlistButtons.length).toBeGreaterThan(0);

    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/me/wishlist') && init?.method === 'POST') {
        return createJsonResponse({ eventId: 11 }, 201);
      }
      if (url.includes('/api/discovery/feeds')) {
        return createJsonResponse({
          featured: [discoveryEvent],
          trending: [],
          popular: [],
          upcoming: [],
          recommended: [],
          free: [],
        });
      }
      if (url.includes('/api/discovery/cities')) {
        return createJsonResponse({ cities: ['Mumbai'] });
      }
      if (url.includes('/api/me/wishlist')) {
        return createJsonResponse({ items: [discoveryEvent] });
      }
      if (url.includes('/api/events/browse')) {
        return createJsonResponse({
          items: [discoveryEvent],
          page: 1,
          pageSize: 12,
          total: 1,
          hasMore: false,
        });
      }
      return createJsonResponse({ events: [] });
    });

    await user.click(wishlistButtons[0]);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/api/me/wishlist') && init?.method === 'POST'
        )
      ).toBe(true);
    });
  });

  it('shows search suggestions and clearable search history', async () => {
    const user = userEvent.setup();
    renderEventsPage();

    const searchInput = await screen.findByLabelText(/search events/i);
    await user.type(searchInput, 'jazz');

    expect(await screen.findByRole('listbox', { name: /suggestions/i })).toBeInTheDocument();
    expect(within(screen.getByRole('listbox', { name: /suggestions/i })).getByText(/mumbai jazz/i)).toBeInTheDocument();

    expect(await screen.findByRole('button', { name: /clear search history/i })).toBeInTheDocument();
  });
});
