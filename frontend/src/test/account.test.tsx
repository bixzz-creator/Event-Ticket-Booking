import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { createJsonResponse, discoveryActivityResponse } from './mockDiscoveryApis';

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

describe('EventHub Account page (/account)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    seedAuthenticatedUser();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderAt(path = '/account') {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    );
  }

  function mockAccountApis() {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);

      if (url.includes('/api/me/profile') && (!init?.method || init.method === 'GET')) {
        return createJsonResponse({
          profile: {
            id: 1,
            name: 'Alice Johnson',
            email: 'alice@example.com',
            role: 'user',
            preferredCity: 'Chennai',
            favoriteCategories: ['Music'],
          },
        });
      }

      if (url.includes('/api/me/wishlist')) {
        return createJsonResponse({
          items: [
            {
              id: 10,
              eventCode: 'EVT-WISH-1',
              name: 'Wishlist Concert',
              venue: 'Arena',
              category: 'Music',
              eventDateTime: '2030-05-01T18:00:00.000Z',
              ticketPrice: 100,
              availableSeats: 5,
              city: 'Chennai',
            },
          ],
        });
      }

      if (url.includes('/api/me/recently-viewed')) {
        return createJsonResponse({
          items: [
            {
              id: 11,
              eventCode: 'EVT-VIEW-1',
              name: 'Recently Viewed Summit',
              venue: 'Hall',
              category: 'Technology',
              eventDateTime: '2030-06-01T10:00:00.000Z',
              ticketPrice: 200,
              availableSeats: 8,
              city: 'Bengaluru',
            },
          ],
        });
      }

      if (url.includes('/api/bookings/me')) {
        return createJsonResponse({
          bookings: [
            {
              id: 42,
              eventId: 10,
              eventName: 'Wishlist Concert',
              category: 'Music',
              venue: 'Arena',
              eventDateTime: '2030-05-01T18:00:00.000Z',
              ticketCount: 2,
              totalPrice: 200,
              status: 'confirmed',
              bookingDate: '2026-01-01T00:00:00.000Z',
            },
          ],
        });
      }

      if (url.includes('/api/me/payments')) {
        return createJsonResponse({
          notice: 'EventHub demo payment history',
          payments: [
            {
              id: 7,
              bookingId: 42,
              eventId: 10,
              amount: 200,
              currency: 'INR',
              method: 'upi',
              status: 'succeeded',
              transactionRef: 'DEMO-TXN-7',
              createdAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        });
      }

      if (url.includes('/api/me/profile') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body ?? '{}')) as {
          name?: string;
          preferredCity?: string;
          favoriteCategories?: string[];
        };
        return createJsonResponse({
          profile: {
            id: 1,
            name: body.name ?? 'Alice Johnson',
            email: 'alice@example.com',
            role: 'user',
            preferredCity: body.preferredCity ?? 'Chennai',
            favoriteCategories: body.favoriteCategories ?? ['Music'],
          },
        });
      }

      if (url.includes('/api/me/password') && init?.method === 'PUT') {
        return createJsonResponse({ message: 'Password updated successfully' });
      }

      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;

      if (url.includes('/api/events')) {
        return createJsonResponse({ events: [] });
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });
  }

  it('renders premium account sections for profile, history and password change', async () => {
    mockAccountApis();
    renderAt('/account');

    expect(await screen.findByTestId('account-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /account/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Alice Johnson')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Chennai')).toBeInTheDocument();
    });

    expect(screen.getAllByText(/wishlist concert/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/recently viewed summit/i)).toBeInTheDocument();
    expect(screen.getByText(/demo-txn-7/i)).toBeInTheDocument();
    expect(screen.getByText(/EH-42/i)).toBeInTheDocument();

    expect(screen.getByLabelText(/current password/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^new password$/i)).toBeInTheDocument();
  });

  it('saves profile preferences and requires current password to change password', async () => {
    mockAccountApis();
    const user = userEvent.setup();
    renderAt('/account');

    await screen.findByTestId('account-page');
    await waitFor(() => {
      expect(screen.getByDisplayValue('Alice Johnson')).toBeInTheDocument();
    });

    const nameInput = screen.getByLabelText(/^name$/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Alice Updated');

    const cityInput = screen.getByLabelText(/preferred city/i);
    await user.clear(cityInput);
    await user.type(cityInput, 'Mumbai');

    await user.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).includes('/api/me/profile') &&
            init?.method === 'PUT' &&
            String(init.body).includes('Alice Updated') &&
            String(init.body).includes('Mumbai')
        )
      ).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: /update password/i }));
    expect(await screen.findByText(/current password is required/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/current password/i), 'Password123');
    await user.type(screen.getByLabelText(/^new password$/i), 'NewPassword123');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).includes('/api/me/password') &&
            init?.method === 'PUT' &&
            String(init.body).includes('Password123') &&
            String(init.body).includes('NewPassword123')
        )
      ).toBe(true);
    });

    expect(await screen.findByText(/password updated/i)).toBeInTheDocument();
  });

  it('exposes Account navigation for authenticated users', async () => {
    mockAccountApis();
    renderAt('/events');

    const nav = await screen.findByRole('navigation', { name: /main navigation/i });
    expect(within(nav).getByRole('link', { name: /^account$/i })).toHaveAttribute(
      'href',
      '/account'
    );
  });
});
