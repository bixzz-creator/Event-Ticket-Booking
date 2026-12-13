import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { BookingTicketCard } from '../components/BookingTicketCard';
import {
  createJsonResponse,
  installCompatibleFetchMock,
  nonDiscoveryCalls,
} from './mockDiscoveryApis';

interface MockBooking {
  id: number;
  userId: number;
  eventId: number;
  ticketCount: number;
  totalPrice: number;
  bookingDate: string;
  status: 'confirmed' | 'cancelled';
  eventCode: string;
  eventName: string;
  venue: string;
  category: string;
  eventDateTime: string;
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

const sampleBookings: MockBooking[] = [
  {
    id: 501,
    userId: 1,
    eventId: 1,
    ticketCount: 2,
    totalPrice: 150,
    bookingDate: '2026-12-01T14:30:00.000Z',
    status: 'confirmed',
    eventCode: 'EVT-MUS-101',
    eventName: 'Neon Skyline Concert',
    venue: 'Grand Arena',
    category: 'Music',
    eventDateTime: '2027-07-15T19:30:00.000Z',
  },
  {
    id: 502,
    userId: 1,
    eventId: 2,
    ticketCount: 1,
    totalPrice: 180,
    bookingDate: '2026-11-20T10:15:00.000Z',
    status: 'cancelled',
    eventCode: 'EVT-TECH-202',
    eventName: 'Future AI Summit',
    venue: 'Metro Convention Center',
    category: 'Technology',
    eventDateTime: '2027-08-20T09:00:00.000Z',
  },
  {
    id: 503,
    userId: 1,
    eventId: 3,
    ticketCount: 3,
    totalPrice: 165,
    bookingDate: '2020-04-01T08:00:00.000Z',
    status: 'confirmed',
    eventCode: 'EVT-SPT-303',
    eventName: 'Midnight Championship Match',
    venue: 'National Stadium',
    category: 'Sports',
    eventDateTime: '2020-05-10T18:00:00.000Z',
  },
];

describe('EventHub My Bookings Page (/bookings)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    seedAuthenticatedUser();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderBookingsPage() {
    return render(
      <MemoryRouter initialEntries={['/bookings']}>
        <AppRoutes />
      </MemoryRouter>
    );
  }

  function mockBookingResponses(responses: Array<Response | Promise<Response>>) {
    const queue = [...responses];
    installCompatibleFetchMock(fetchMock, async (url) => {
      if (url.includes('/api/bookings')) {
        const next = queue.shift();
        if (!next) {
          throw new Error(`Unexpected bookings fetch: ${url}`);
        }
        return next;
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
  }

  describe('loading, details, badges, empty and error states', () => {
    it('shows a loading state while fetching user bookings', async () => {
      let resolveFetch!: (value: Response) => void;
      mockBookingResponses([
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
      ]);

      renderBookingsPage();

      expect(screen.getByRole('status')).toHaveTextContent(/loading bookings/i);

      resolveFetch(createJsonResponse({ bookings: sampleBookings }));

      expect(await screen.findByText('Neon Skyline Concert')).toBeInTheDocument();
    });

    it('fetches bookings with the JWT header and displays complete ticket and booking details', async () => {
      mockBookingResponses([createJsonResponse({ bookings: [sampleBookings[0]] })]);

      renderBookingsPage();

      const card = await screen.findByTestId('booking-card-501');

      expect(within(card).getByText('Neon Skyline Concert')).toBeInTheDocument();
      expect(within(card).getByText('EVT-MUS-101')).toBeInTheDocument();
      expect(within(card).getByText(/Grand Arena/i)).toBeInTheDocument();
      expect(within(card).getByText(/2027/)).toBeInTheDocument();
      expect(within(card).getByText(/#?501/)).toBeInTheDocument();
      expect(within(card).getByText(/2 tickets/i)).toBeInTheDocument();
      expect(within(card).getByText(/2026/)).toBeInTheDocument();
      expect(within(card).getByText(/₹150\.00/)).toBeInTheDocument();
      expect(within(card).getByTestId('booking-status-501')).toHaveTextContent(/confirmed/i);

      expect(fetchMock).toHaveBeenCalledWith(
        '/api/bookings/me',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer test-jwt-token-123',
          }),
        })
      );
    });

    it('renders confirmed and cancelled bookings with distinct status badges', async () => {
      mockBookingResponses([
        createJsonResponse({ bookings: [sampleBookings[0], sampleBookings[1]] }),
      ]);

      renderBookingsPage();

      const confirmedBadge = await screen.findByTestId('booking-status-501');
      const cancelledBadge = screen.getByTestId('booking-status-502');

      expect(confirmedBadge).toHaveTextContent(/confirmed/i);
      expect(cancelledBadge).toHaveTextContent(/cancelled/i);
      expect(confirmedBadge.className).not.toBe(cancelledBadge.className);
    });

    it('shows an empty state when the user has no bookings', async () => {
      mockBookingResponses([createJsonResponse({ bookings: [] })]);

      renderBookingsPage();

      expect(
        await screen.findByRole('heading', { name: /no bookings yet/i })
      ).toBeInTheDocument();
    });

    it('shows an error alert when fetching bookings fails', async () => {
      mockBookingResponses([
        createJsonResponse({ error: 'Failed to load bookings from server' }, 500),
      ]);

      renderBookingsPage();

      expect(await screen.findByRole('alert')).toHaveTextContent(
        /failed to load bookings from server/i
      );
    });
  });

  describe('cancellation eligibility and confirmation flow', () => {
    it('shows Cancel Booking only for confirmed upcoming bookings and not for cancelled or started events', async () => {
      mockBookingResponses([createJsonResponse({ bookings: sampleBookings })]);

      renderBookingsPage();

      const confirmedUpcomingCard = await screen.findByTestId('booking-card-501');
      const cancelledCard = screen.getByTestId('booking-card-502');
      const startedEventCard = screen.getByTestId('booking-card-503');

      expect(
        within(confirmedUpcomingCard).getByRole('button', { name: /cancel booking/i })
      ).toBeEnabled();

      expect(
        within(cancelledCard).queryByRole('button', { name: /cancel booking/i })
      ).not.toBeInTheDocument();

      expect(
        within(startedEventCard).queryByRole('button', { name: /cancel booking/i })
      ).not.toBeInTheDocument();
    });

    it('opens a confirmation modal when clicking Cancel Booking and closing it does not cancel', async () => {
      const user = userEvent.setup();
      mockBookingResponses([createJsonResponse({ bookings: sampleBookings })]);

      renderBookingsPage();

      const card = await screen.findByTestId('booking-card-501');
      await user.click(within(card).getByRole('button', { name: /cancel booking/i }));

      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText(/Neon Skyline Concert/i)).toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: /keep booking|close/i }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(nonDiscoveryCalls(fetchMock)).toHaveLength(2);
    });

    it('sends POST /api/bookings/:id/cancel with JWT token, shows confirmation, and refreshes bookings', async () => {
      const user = userEvent.setup();
      mockBookingResponses([
        createJsonResponse({ bookings: sampleBookings }),
        createJsonResponse({
          booking: {
            id: 501,
            userId: 1,
            eventId: 1,
            ticketCount: 2,
            totalPrice: 150,
            bookingDate: '2026-12-01T14:30:00.000Z',
            status: 'cancelled',
          },
        }),
        createJsonResponse({
          bookings: [
            { ...sampleBookings[0], status: 'cancelled' },
            sampleBookings[1],
            sampleBookings[2],
          ],
        }),
      ]);

      renderBookingsPage();

      const card = await screen.findByTestId('booking-card-501');
      await user.click(within(card).getByRole('button', { name: /cancel booking/i }));

      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: /confirm cancellation/i }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/bookings/501/cancel',
          expect.objectContaining({
            method: 'POST',
            headers: expect.objectContaining({
              Authorization: 'Bearer test-jwt-token-123',
            }),
          })
        );
      });

      expect(
        await screen.findByRole('heading', { name: /booking cancelled/i })
      ).toBeInTheDocument();

      await waitFor(() => {
        expect(screen.getByTestId('booking-status-501')).toHaveTextContent(/cancelled/i);
      });

      expect(
        within(screen.getByTestId('booking-card-501')).queryByRole('button', {
          name: /cancel booking/i,
        })
      ).not.toBeInTheDocument();
      expect(nonDiscoveryCalls(fetchMock)).toHaveLength(5);
      expect(nonDiscoveryCalls(fetchMock)[3][0]).toBe('/api/bookings/me');
    });

    it('prevents duplicate cancellation requests while loading', async () => {
      const user = userEvent.setup();
      let resolveCancel!: (value: Response) => void;

      mockBookingResponses([
        createJsonResponse({ bookings: sampleBookings }),
        new Promise<Response>((resolve) => {
          resolveCancel = resolve;
        }),
        createJsonResponse({
          bookings: [
            { ...sampleBookings[0], status: 'cancelled' },
            sampleBookings[1],
            sampleBookings[2],
          ],
        }),
      ]);

      renderBookingsPage();

      const card = await screen.findByTestId('booking-card-501');
      await user.click(within(card).getByRole('button', { name: /cancel booking/i }));

      const dialog = screen.getByRole('dialog');
      const confirmBtn = within(dialog).getByRole('button', { name: /confirm cancellation/i });

      await user.click(confirmBtn);

      expect(confirmBtn).toBeDisabled();
      expect(confirmBtn).toHaveTextContent(/cancelling/i);

      await user.click(confirmBtn);
      const cancelCalls = fetchMock.mock.calls.filter(([url]) => url === '/api/bookings/501/cancel');
      expect(cancelCalls).toHaveLength(1);

      resolveCancel(
        createJsonResponse({
          booking: {
            id: 501,
            userId: 1,
            eventId: 1,
            ticketCount: 2,
            totalPrice: 150,
            bookingDate: '2026-12-01T14:30:00.000Z',
            status: 'cancelled',
          },
        })
      );

      expect(
        await screen.findByRole('heading', { name: /booking cancelled/i })
      ).toBeInTheDocument();
    });

    it('displays the backend error on failed cancellation without changing booking status locally', async () => {
      const user = userEvent.setup();
      mockBookingResponses([
        createJsonResponse({ bookings: sampleBookings }),
        createJsonResponse({ error: 'Cannot cancel a booking after the event has started' }, 400),
      ]);

      renderBookingsPage();

      const card = await screen.findByTestId('booking-card-501');
      await user.click(within(card).getByRole('button', { name: /cancel booking/i }));

      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: /confirm cancellation/i }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        /cannot cancel a booking after the event has started/i
      );

      expect(screen.getByTestId('booking-status-501')).toHaveTextContent(/confirmed/i);
      expect(nonDiscoveryCalls(fetchMock)).toHaveLength(3);
    });
  });
});

describe('booking amount labels', () => {
  it('labels demo payments and shows a refund only when one is present', () => {
    const { rerender } = render(
      <BookingTicketCard
        booking={{
          ...sampleBookings[0],
          paymentSource: 'demo',
          coverImageUrl: 'https://images.example.test/cover.jpg',
          refund: null,
        }}
        onRequestCancel={() => undefined}
      />
    );

    expect(screen.getByText('Demo Amount Paid')).toBeInTheDocument();
    expect(screen.queryByTestId('booking-refund')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Neon Skyline Concert' })).toHaveAttribute(
      'src',
      'https://images.example.test/cover.jpg'
    );

    rerender(
      <BookingTicketCard
        booking={{
          ...sampleBookings[0],
          paymentSource: 'direct',
          refund: { status: 'completed', amount: 90 },
        }}
        onRequestCancel={() => undefined}
      />
    );

    expect(screen.getByText('Booking Total')).toBeInTheDocument();
    expect(screen.getByTestId('booking-refund')).toHaveTextContent('Refund completed');
    expect(screen.getByTestId('booking-refund')).toHaveTextContent('₹90.00');
  });

  it('renders a signed QR code on a confirmed ticket', async () => {
    render(
      <BookingTicketCard
        booking={{
          ...sampleBookings[0],
          paymentSource: 'demo',
          refund: null,
        }}
        tickets={[
          {
            ticketRef: 'EHTKT-ABC123',
            qrPayload: 'EHTKT-ABC123:abcdef',
            status: 'valid',
            bookingId: 501,
            seatLabel: null,
          },
        ]}
        onRequestCancel={() => undefined}
      />
    );

    expect(await screen.findByTestId('ticket-qr')).toBeInTheDocument();
    expect(screen.getByText('EHTKT-ABC123')).toBeInTheDocument();
  });
});
