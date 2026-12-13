import { render, screen, waitFor } from '@testing-library/react';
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

const detailedEvent = {
  id: 42,
  eventCode: 'DET-42',
  name: 'Goa Sunset Festival',
  venue: 'Vagator Cliffs',
  city: 'Goa',
  category: 'Music',
  eventDateTime: '2027-12-01T12:30:00.000Z',
  ticketPrice: 2499,
  availableSeats: 80,
  coverImageUrl: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=1600',
  galleryImages: ['https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=800'],
  description: 'Fictional demo beach festival for EventHub.',
  organizerName: 'Coastline Live',
  organizerInfo: 'Demo organizer',
  performers: [{ name: 'DJ Mira', role: 'Headliner' }],
  durationMinutes: 240,
  ageRestriction: '16+',
  rules: 'No glass bottles.',
  cancellationPolicy: 'Refunds until 24h before.',
  accessibilityInfo: 'Accessible pathways available.',
  faqs: [{ question: 'Is parking available?', answer: 'Yes, paid parking nearby.' }],
  isFeatured: true,
  isSoldOut: false,
  isLimitedAvailability: false,
  isFree: false,
};

describe('Event details page (/events/:id)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    seedAuthenticatedUser();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/events/42/calendar.ics')) {
        return new Response('BEGIN:VCALENDAR\nEND:VCALENDAR', {
          status: 200,
          headers: { 'Content-Type': 'text/calendar' },
        });
      }
      if (url.includes('/api/events/42')) {
        return createJsonResponse({ event: detailedEvent, related: [], reviews: null });
      }
      if (url.includes('/api/me/wishlist')) {
        return createJsonResponse({ items: [] });
      }
      if (url.includes('/api/me/recently-viewed')) {
        return createJsonResponse({ eventId: 42 });
      }
      return createJsonResponse({ error: `Unhandled ${url}` }, 500);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders cinematic details, policies, FAQ, and book now CTA', async () => {
    render(
      <MemoryRouter initialEntries={['/events/42']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: /goa sunset festival/i })).toBeInTheDocument();
    expect(screen.getByText(/vagator cliffs/i)).toBeInTheDocument();
    expect(screen.getByText(/coastline live/i)).toBeInTheDocument();
    expect(screen.getByText(/dj mira/i)).toBeInTheDocument();
    expect(screen.getByText(/no glass bottles/i)).toBeInTheDocument();
    expect(screen.getByText(/is parking available/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /book now/i }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/rating/i)).not.toBeInTheDocument();
  });

  it('supports share and calendar download actions', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:ics');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <MemoryRouter initialEntries={['/events/42']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: /goa sunset festival/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /share event/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalled();
    });

    await user.click(screen.getByRole('button', { name: /add to calendar/i }));
    await waitFor(() => {
      expect(createObjectURL).toHaveBeenCalled();
    });
  });
});
