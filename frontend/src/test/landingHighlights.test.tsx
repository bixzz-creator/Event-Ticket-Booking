import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Landing page public highlights', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/discovery/public-highlights')) {
        return createJsonResponse({
          featured: [
            {
              id: 1,
              eventCode: 'PUB-1',
              name: 'Mumbai Neon Nights',
              venue: 'NSCI Dome',
              city: 'Mumbai',
              category: 'Music',
              eventDateTime: '2027-07-01T14:00:00.000Z',
              ticketPrice: 1499,
              availableSeats: 100,
              coverImageUrl: null,
              isFeatured: true,
              isSoldOut: false,
              isLimitedAvailability: false,
              isFree: false,
            },
          ],
          trending: [
            {
              id: 2,
              eventCode: 'PUB-2',
              name: 'Delhi Comedy Circuit',
              venue: 'Canvas',
              city: 'Delhi',
              category: 'Comedy',
              eventDateTime: '2027-07-05T14:00:00.000Z',
              ticketPrice: 799,
              availableSeats: 40,
              coverImageUrl: null,
              isFeatured: false,
              isSoldOut: false,
              isLimitedAvailability: false,
              isFree: false,
            },
          ],
          upcoming: [
            {
              id: 3,
              eventCode: 'PUB-3',
              name: 'Bengaluru Tech Summit',
              venue: 'Palace Grounds',
              city: 'Bengaluru',
              category: 'Technology',
              eventDateTime: '2027-07-10T04:30:00.000Z',
              ticketPrice: 1999,
              availableSeats: 200,
              coverImageUrl: null,
              isFeatured: false,
              isSoldOut: false,
              isLimitedAvailability: false,
              isFree: false,
            },
          ],
          categories: ['Music', 'Comedy', 'Technology'],
          cities: ['Mumbai', 'Delhi', 'Bengaluru'],
        });
      }
      return createJsonResponse({ error: `Unhandled ${url}` }, 500);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows featured, trending, category and city exploration from public highlights', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText(/mumbai neon nights/i)).toBeInTheDocument();
    expect(screen.getByText(/delhi comedy circuit/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /explore by category/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /explore by city/i })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /create account|register/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /log in|login|sign in/i }).length).toBeGreaterThan(0);
  });
});
