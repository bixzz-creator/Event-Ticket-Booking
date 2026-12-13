import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { createJsonResponse, discoveryActivityResponse } from './mockDiscoveryApis';

function seedUser() {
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

const gaEvent = {
  id: 1,
  eventCode: 'EVT-GA-101',
  name: 'Open Floor Night',
  venue: 'Club Hall',
  category: 'Music',
  eventDateTime: '2027-07-15T19:30:00.000Z',
  ticketPrice: 75,
  availableSeats: 4,
  seatingMode: 'ga',
};

const reservedEvent = {
  id: 2,
  eventCode: 'EVT-RES-202',
  name: 'Reserved Gala Night',
  venue: 'Grand Arena',
  category: 'Music',
  eventDateTime: '2027-08-20T19:30:00.000Z',
  ticketPrice: 500,
  availableSeats: 8,
  seatingMode: 'reserved',
};

describe('Event card booking navigation by seating mode', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    seedUser();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function installRouter() {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;

      if (url === '/api/events' || url.endsWith('/api/events')) {
        return createJsonResponse({ events: [gaEvent, reservedEvent] });
      }

      if (url.includes('/api/events/2/seats')) {
        return createJsonResponse({
          seatingMode: 'reserved',
          seats: [
            {
              id: 21,
              eventId: 2,
              ticketCategoryId: 1,
              categoryCode: 'GOLD',
              section: 'A',
              rowLabel: '1',
              seatNumber: '1',
              status: 'available',
              isAccessible: false,
            },
          ],
        });
      }

      if (url.includes('/api/events/2/categories')) {
        return createJsonResponse({
          categories: [
            {
              id: 1,
              eventId: 2,
              code: 'GOLD',
              name: 'Gold',
              price: 500,
              capacity: 8,
              availableCount: 8,
              sortOrder: 1,
            },
          ],
        });
      }

      if (url.includes('/api/events/1/seats')) {
        return createJsonResponse({ seatingMode: 'ga', seats: [] });
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });
  }

  it('opens the original booking modal for general-admission events', async () => {
    const user = userEvent.setup();
    installRouter();

    render(
      <MemoryRouter initialEntries={['/events']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await screen.findByText('Open Floor Night');
    await user.click(
      within(screen.getByTestId('event-card-1')).getByRole('button', { name: /book tickets/i })
    );

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).getByText('Open Floor Night')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /select seats/i })).not.toBeInTheDocument();
  });

  it('navigates reserved-seating event cards to seat selection', async () => {
    const user = userEvent.setup();
    installRouter();

    render(
      <MemoryRouter initialEntries={['/events']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await screen.findByText('Reserved Gala Night');
    await user.click(
      within(screen.getByTestId('event-card-2')).getByRole('button', { name: /book tickets/i })
    );

    expect(await screen.findByRole('heading', { name: /select seats/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
