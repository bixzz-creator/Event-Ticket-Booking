import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import {
  countNonDiscoveryCalls,
  discoveryActivityResponse,
  nonDiscoveryCalls,
} from './mockDiscoveryApis';

const { confettiMock, confettiResetMock } = vi.hoisted(() => ({
  confettiMock: vi.fn(),
  confettiResetMock: vi.fn(),
}));

vi.mock('canvas-confetti', () => {
  const fn = Object.assign(confettiMock, { reset: confettiResetMock });
  return { default: fn };
});

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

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

const sampleEvents = [
  {
    id: 1,
    eventCode: 'EVT-MUS-101',
    name: 'Neon Skyline Concert',
    venue: 'Grand Arena',
    category: 'Music',
    eventDateTime: '2027-07-15T19:30:00.000Z',
    ticketPrice: 75,
    availableSeats: 4,
  },
];

describe('EventHub Interactive Experience & 3D Depth Background', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    confettiMock.mockReset();
    confettiResetMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function queueAssessment(...responses: Array<Response | Promise<Response>>) {
    let index = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;
      if (url.includes('/api/tickets/me')) {
        return createJsonResponse({ tickets: [] });
      }
      if (index >= responses.length) {
        throw new Error('Unexpected non-discovery fetch: ' + url);
      }
      return responses[index++];
    });
  }


  it('triggers dual-sided confetti strictly once on confirmed checkout payment', async () => {
    const user = userEvent.setup();
    seedUser();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'POST' && url.includes('/api/checkout/pay')) {
        return createJsonResponse(
          {
            booking: {
              id: 777,
              userId: 1,
              eventId: 1,
              ticketCount: 2,
              totalPrice: 150,
              bookingDate: '2027-01-10T10:00:00.000Z',
              status: 'confirmed',
            },
            payment: {
              id: 9,
              status: 'succeeded',
              method: 'upi',
              amount: 150,
              currency: 'INR',
              transactionRef: 'EHDEMO-777',
              idempotencyKey: 'ui-key',
            },
            notice: 'EventHub demo checkout — no real money is deducted',
          },
          201
        );
      }
      if (method === 'POST' && url.includes('/api/checkout/preview')) {
        return createJsonResponse({
          eventId: 1,
          holdId: null,
          admission: 'ga',
          quantity: 2,
          eventName: 'Neon Skyline Concert',
          venue: 'Grand Arena',
          eventDateTime: '2027-07-15T19:30:00.000Z',
          seats: [],
          subtotal: 150,
          discountAmount: 0,
          total: 150,
          currency: 'INR',
          promoCode: null,
          expiresAt: null,
        });
      }
      if (url.includes('/api/checkout/demo-methods')) {
        return createJsonResponse({
          notice: 'EventHub demo checkout — no real money is deducted',
          methods: [{ id: 'upi', label: 'UPI' }],
          accounts: [
            {
              id: 'upi-success',
              method: 'upi',
              label: 'demo@eventhub (success)',
              outcome: 'success',
              hint: 'Predefined demo UPI ID',
            },
          ],
        });
      }
      if (url.includes('/api/bookings/me')) {
        return createJsonResponse({
          bookings: [
            {
              id: 777,
              userId: 1,
              eventId: 1,
              ticketCount: 2,
              totalPrice: 150,
              bookingDate: '2027-01-10T10:00:00.000Z',
              status: 'confirmed',
              eventCode: 'EVT-MUS-101',
              eventName: 'Neon Skyline Concert',
              venue: 'Grand Arena',
              category: 'Music',
              eventDateTime: '2027-07-15T19:30:00.000Z',
              paymentSource: 'demo',
              refund: null,
            },
          ],
        });
      }
      if (url.includes('/api/tickets/me')) {
        return createJsonResponse({
          tickets: [
            {
              ticketRef: 'EHTKT-777',
              qrPayload: 'EHTKT-777:abc',
              status: 'valid',
              bookingId: 777,
              seatLabel: null,
            },
          ],
        });
      }
      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;
      throw new Error('Unexpected fetch: ' + method + ' ' + url);
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/checkout?eventId=1&quantity=2']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(confettiMock).not.toHaveBeenCalled();
    expect(await screen.findByText(/Neon Skyline Concert/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /pay ₹/i }));

    expect(await screen.findByRole('heading', { name: /you're in!/i })).toBeInTheDocument();
    expect(screen.getByText(/EHDEMO-777/i)).toBeInTheDocument();
    expect(screen.getByText(/Booking #777/i)).toBeInTheDocument();

    // Confetti burst fired from both left (origin.x < 0.2) and right (origin.x > 0.8) sides (initial wave = 2, with optional 220ms follow-up wave = 4)
    expect([2, 4]).toContain(confettiMock.mock.calls.length);
    const origins = confettiMock.mock.calls.map(([opts]) => opts?.origin?.x);
    expect(origins.some((x) => typeof x === 'number' && x < 0.2)).toBe(true);
    expect(origins.some((x) => typeof x === 'number' && x > 0.8)).toBe(true);

    // Cleans up confetti particles on unmount
    unmount();
    expect(confettiResetMock).toHaveBeenCalled();
  });

  it('never triggers confetti when demo payment fails', async () => {
    const user = userEvent.setup();
    seedUser();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'POST' && url.includes('/api/checkout/pay')) {
        return createJsonResponse(
          { error: 'Demo payment declined by dummy account', notice: 'demo' },
          402
        );
      }
      if (method === 'POST' && url.includes('/api/checkout/preview')) {
        return createJsonResponse({
          eventId: 1,
          holdId: null,
          admission: 'ga',
          quantity: 1,
          eventName: 'Neon Skyline Concert',
          venue: 'Grand Arena',
          eventDateTime: '2027-07-15T19:30:00.000Z',
          seats: [],
          subtotal: 75,
          discountAmount: 0,
          total: 75,
          currency: 'INR',
          promoCode: null,
          expiresAt: null,
        });
      }
      if (url.includes('/api/checkout/demo-methods')) {
        return createJsonResponse({
          notice: 'EventHub demo checkout — no real money is deducted',
          methods: [{ id: 'upi', label: 'UPI' }],
          accounts: [
            {
              id: 'upi-fail',
              method: 'upi',
              label: 'fail@eventhub (failure)',
              outcome: 'failure',
              hint: 'Declines',
            },
          ],
        });
      }
      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;
      throw new Error('Unexpected fetch: ' + url);
    });

    render(
      <MemoryRouter initialEntries={['/checkout?eventId=1&quantity=1']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await user.click(await screen.findByRole('button', { name: /pay ₹/i }));
    expect(await screen.findByText('Payment failed')).toBeInTheDocument();
    expect(confettiMock).not.toHaveBeenCalled();
  });

  it('never triggers confetti on booking cancellation', async () => {
    const user = userEvent.setup();
    seedUser();

    const mockBooking = {
      id: 801,
      userId: 1,
      eventId: 1,
      ticketCount: 1,
      totalPrice: 75,
      bookingDate: '2026-12-01T14:30:00.000Z',
      status: 'confirmed' as const,
      eventCode: 'EVT-MUS-101',
      eventName: 'Neon Skyline Concert',
      venue: 'Grand Arena',
      category: 'Music',
      eventDateTime: '2027-07-15T19:30:00.000Z',
    };

    queueAssessment(createJsonResponse({ bookings: [mockBooking] }),
      createJsonResponse({ booking: { ...mockBooking, status: 'cancelled' } }),
      createJsonResponse({ bookings: [{ ...mockBooking, status: 'cancelled' }] }));

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const card = await screen.findByTestId('booking-card-801');
    await user.click(within(card).getByRole('button', { name: /cancel booking/i }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /confirm cancellation/i })
    );

    expect(
      await screen.findByRole('heading', { name: /booking cancelled/i })
    ).toBeInTheDocument();
    expect(confettiMock).not.toHaveBeenCalled();
  });

  it('renders the full-screen 3D infinite-depth background across all 10 categories on hero and auth pages with pause controls', async () => {
    const user = userEvent.setup();

    // 1. Login page 3D background + pause toggle + stationary form
    const { unmount } = render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const authBg = screen.getByTestId('infinite-depth-background');
    expect(authBg).toHaveAttribute('data-layer-count', '10');
    expect(authBg).toHaveAttribute('data-paused', 'false');
    expect(screen.getAllByText(/life happens/i).length).toBeGreaterThanOrEqual(1);

    const pauseBgBtn = screen.getByRole('button', { name: /pause background animation/i });
    await user.click(pauseBgBtn);
    expect(authBg).toHaveAttribute('data-paused', 'true');
    expect(screen.getByRole('button', { name: /play background animation/i })).toBeInTheDocument();
    unmount();

    // 2. Landing hero 3D background across all 10 categories + quick category chip search
    seedUser();
    queueAssessment(createJsonResponse({ events: sampleEvents }),
      createJsonResponse({ events: sampleEvents }));

    render(
      <MemoryRouter initialEntries={['/events']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await screen.findByText('Neon Skyline Concert');
    const heroBg = screen.getByTestId('infinite-depth-background');
    expect(heroBg).toHaveAttribute('data-layer-count', '10');
    expect(screen.getAllByText(/life happens/i).length).toBeGreaterThanOrEqual(1);

    // Quick category filter chip searches backend with category parameter
    await user.click(screen.getByRole('button', { name: /technology & ai/i }));
    await waitFor(() => {
      expect(countNonDiscoveryCalls(fetchMock)).toBe(2);
    });
    expect(String(nonDiscoveryCalls(fetchMock)[1][0])).toContain(
      '/api/events/search?category=Technology'
    );
  });

  it('renders the full-width category marquee above the footer with accessible pause control and no Typography & Media footer column', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const marquee = screen.getByTestId('category-marquee');
    expect(marquee).toHaveAttribute('data-paused', 'false');

    for (const label of [
      'MUSIC',
      'SPORTS',
      'TECHNOLOGY',
      'COMEDY',
      'THEATER',
      'FOOD & DRINK',
      'ART',
      'BUSINESS',
      'CINEMA',
      'WELLNESS',
    ]) {
      expect(marquee).toHaveTextContent(label);
    }

    const pauseToggle = screen.getByTestId('marquee-pause-toggle');
    expect(pauseToggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(pauseToggle);
    expect(marquee).toHaveAttribute('data-paused', 'true');
    expect(pauseToggle).toHaveAttribute('aria-pressed', 'true');

    expect(screen.queryByText(/typography & media/i)).not.toBeInTheDocument();
  });
});
