import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { createJsonResponse, discoveryActivityResponse } from './mockDiscoveryApis';

function seedAdminSession() {
  localStorage.setItem('eventhub_token', 'admin-jwt-token-999');
  localStorage.setItem(
    'eventhub_user',
    JSON.stringify({
      id: 1,
      name: 'Site Admin',
      email: 'admin@example.com',
      role: 'admin',
    })
  );
}

const sampleEvents = [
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
];

const analyticsPayload = {
  summary: {
    users: 12,
    events: 4,
    confirmedBookings: 9,
    cancelledBookings: 2,
    simulatedRevenue: 18500,
    refundCount: 1,
    refundAmount: 750,
  },
  popularEvents: [
    {
      eventId: 1,
      eventName: 'Neon Skyline Concert',
      bookingCount: 5,
      revenue: 9000,
    },
  ],
  categoryPerformance: [{ category: 'Music', eventCount: 2, bookingCount: 5, revenue: 9000 }],
  seatOccupancy: [
    {
      eventId: 1,
      eventName: 'Neon Skyline Concert',
      capacity: 100,
      bookedSeats: 58,
      occupancyPercent: 58,
    },
  ],
  paymentMethodDistribution: [
    { method: 'upi', count: 4, amount: 8000 },
    { method: 'card', count: 3, amount: 6500 },
  ],
};

describe('EventHub Admin Analytics Dashboard', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    seedAdminSession();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderAdmin() {
    return render(
      <MemoryRouter initialEntries={['/admin']}>
        <AppRoutes />
      </MemoryRouter>
    );
  }

  function mockAdminApis(overrides?: {
    reviews?: unknown[];
    promos?: unknown[];
    bookings?: unknown[];
    payments?: unknown[];
  }) {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;

      if (url.includes('/api/events') && (!init?.method || init.method === 'GET') && !url.includes('/reviews')) {
        return createJsonResponse({ events: sampleEvents });
      }
      if (url.includes('/api/admin/analytics')) {
        return createJsonResponse(analyticsPayload);
      }
      if (url.includes('/api/admin/promos') && (!init?.method || init.method === 'GET')) {
        return createJsonResponse({
          promos:
            overrides?.promos ??
            [
              {
                id: 7,
                code: 'TEAL20',
                description: 'Launch offer',
                discountType: 'percent',
                discountValue: 20,
                redemptionCount: 3,
                maxRedemptions: 100,
                isActive: true,
              },
            ],
        });
      }
      if (url.includes('/api/admin/bookings')) {
        return createJsonResponse({
          bookings:
            overrides?.bookings ??
            [
              {
                id: 42,
                userEmail: 'buyer@example.com',
                eventName: 'Neon Skyline Concert',
                status: 'confirmed',
                totalPrice: 150,
                ticketCount: 2,
                bookingDate: '2026-01-01T00:00:00.000Z',
              },
            ],
        });
      }
      if (url.includes('/api/admin/payments')) {
        return createJsonResponse({
          payments:
            overrides?.payments ??
            [
              {
                id: 9,
                method: 'upi',
                amount: 150,
                status: 'succeeded',
                transactionRef: 'txn-9',
                userEmail: 'buyer@example.com',
                eventName: 'Neon Skyline Concert',
              },
            ],
        });
      }
      if (url.includes('/api/admin/reviews')) {
        return createJsonResponse({
          reviews:
            overrides?.reviews ??
            [
              {
                id: 3,
                eventName: 'Neon Skyline Concert',
                userName: 'Buyer',
                rating: 5,
                body: 'Amazing night',
                moderationStatus: 'pending',
              },
            ],
        });
      }
      if (url.includes('/api/admin/audit-logs')) {
        return createJsonResponse({
          logs: [
            {
              id: 1,
              action: 'promo.create',
              entityType: 'promo',
              entityId: 7,
              createdAt: '2026-01-02T00:00:00.000Z',
              adminEmail: 'admin@example.com',
            },
          ],
        });
      }
      if (url.includes('/api/admin/support/tickets')) {
        return createJsonResponse({
          tickets: [],
          notice: 'Support management requires Phase 6',
        });
      }
      if (url.includes('/api/admin/tickets/verify') && init?.method === 'POST') {
        return createJsonResponse({
          valid: true,
          ticket: { ticketRef: 'EH-TEST-1', status: 'valid', eventName: 'Neon Skyline Concert' },
        });
      }
      if (url.includes('/api/admin/reports/export')) {
        return new Response('id,userEmail,eventName,status,totalPrice\n42,buyer@example.com,Neon,confirmed,150\n', {
          status: 200,
          headers: { 'Content-Type': 'text/csv' },
        });
      }
      if (url.includes('/api/admin/promos') && init?.method === 'POST') {
        return createJsonResponse(
          {
            promo: {
              id: 99,
              code: 'NEWCODE',
              description: 'Fresh',
              discountType: 'flat',
              discountValue: 50,
              isActive: true,
              redemptionCount: 0,
              maxRedemptions: null,
            },
          },
          201
        );
      }
      if (url.includes('/api/admin/reviews/') && url.includes('/moderate') && init?.method === 'PATCH') {
        return createJsonResponse({
          review: {
            id: 3,
            moderationStatus: 'approved',
          },
        });
      }

      throw new Error(`Unexpected fetch: ${url} ${init?.method ?? 'GET'}`);
    });
  }

  it('surfaces analytics KPIs, popular events, occupancy and payment mix from live APIs', async () => {
    const user = userEvent.setup();
    mockAdminApis();
    renderAdmin();

    await screen.findByTestId('admin-event-row-1');

    await user.click(screen.getByRole('tab', { name: /analytics/i }));

    const analytics = await screen.findByTestId('admin-analytics-panel');
    expect(within(analytics).getByText(/12/)).toBeInTheDocument();
    expect(within(analytics).getByText(/18,?500|₹18,500/i)).toBeInTheDocument();
    expect(within(analytics).getAllByText(/Neon Skyline Concert/i).length).toBeGreaterThan(0);
    expect(within(analytics).getByText(/58%/)).toBeInTheDocument();
    expect(within(analytics).getByText(/upi/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/analytics',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer admin-jwt-token-999',
          }),
        })
      );
    });
  });

  it('lets admins manage promos, moderate reviews, verify tickets and export CSV', async () => {
    const user = userEvent.setup();
    mockAdminApis();
    renderAdmin();
    await screen.findByTestId('admin-event-row-1');

    await user.click(screen.getByRole('tab', { name: /operations/i }));

    const ops = await screen.findByTestId('admin-operations-panel');
    expect(within(ops).getByTestId('admin-audit-log')).toHaveTextContent('promo.create');
    expect(within(ops).getByText('TEAL20')).toBeInTheDocument();
    expect(within(ops).getByText(/Amazing night/i)).toBeInTheDocument();
    expect(within(ops).getAllByText(/buyer@example.com/i).length).toBeGreaterThan(0);

    await user.click(within(ops).getByRole('button', { name: /approve/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/reviews/3/moderate',
        expect.objectContaining({ method: 'PATCH' })
      );
    });

    const verifyInput = within(ops).getByLabelText(/ticket ref|qr/i);
    await user.type(verifyInput, 'EH-TEST-1');
    await user.click(within(ops).getByRole('button', { name: /verify ticket/i }));
    expect(await within(ops).findByText(/valid/i)).toBeInTheDocument();

    await user.click(within(ops).getByRole('button', { name: /export csv/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/admin/reports/export'),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer admin-jwt-token-999',
          }),
        })
      );
    });
  });
});
