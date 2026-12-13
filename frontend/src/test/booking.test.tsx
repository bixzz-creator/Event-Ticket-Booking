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
    availableSeats: 4,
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

describe('EventHub Ticket Booking Modal Flow', () => {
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

  function queueAssessment(...responses: Array<Response | Promise<Response>>) {
    let index = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;
      if (index >= responses.length) {
        throw new Error('Unexpected non-discovery fetch: ' + url);
      }
      return responses[index++];
    });
  }


  function renderEventsPage() {
    return render(
      <MemoryRouter initialEntries={['/events']}>
        <AppRoutes />
      </MemoryRouter>
    );
  }

  async function openBookingModalForFirstEvent(user: ReturnType<typeof userEvent.setup>) {
    renderEventsPage();
    await screen.findByText('Neon Skyline Concert');

    const card = screen.getByTestId('event-card-1');
    await user.click(within(card).getByRole('button', { name: /book tickets/i }));

    return screen.getByRole('dialog');
  }

  it('opens a booking modal with the selected event details and default quantity of 1', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }));

    const dialog = await openBookingModalForFirstEvent(user);

    expect(within(dialog).getByText('Neon Skyline Concert')).toBeInTheDocument();
    expect(within(dialog).getByText('EVT-MUS-101')).toBeInTheDocument();
    expect(within(dialog).getByText(/Grand Arena/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/4 seats left/i)).toBeInTheDocument();

    const quantityInput = within(dialog).getByLabelText(/ticket quantity/i);
    expect(quantityInput).toHaveValue(1);
    expect(within(dialog).getByTestId('booking-total-price')).toHaveTextContent('₹75.00');
  });

  it('lets users increase and decrease ticket quantity and automatically updates the total price', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }));

    const dialog = await openBookingModalForFirstEvent(user);
    const quantityInput = within(dialog).getByLabelText(/ticket quantity/i);
    const increaseBtn = within(dialog).getByRole('button', { name: /increase quantity/i });
    const decreaseBtn = within(dialog).getByRole('button', { name: /decrease quantity/i });
    const totalPrice = within(dialog).getByTestId('booking-total-price');

    expect(decreaseBtn).toBeDisabled();
    expect(totalPrice).toHaveTextContent('₹75.00');

    await user.click(increaseBtn);
    expect(quantityInput).toHaveValue(2);
    expect(totalPrice).toHaveTextContent('₹150.00');
    expect(decreaseBtn).toBeEnabled();

    await user.click(increaseBtn);
    expect(quantityInput).toHaveValue(3);
    expect(totalPrice).toHaveTextContent('₹225.00');

    await user.click(decreaseBtn);
    expect(quantityInput).toHaveValue(2);
    expect(totalPrice).toHaveTextContent('₹150.00');
  });

  it('validates that ticket quantity is a positive whole number and cannot exceed available seats', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }));

    const dialog = await openBookingModalForFirstEvent(user);
    const quantityInput = within(dialog).getByLabelText(/ticket quantity/i);
    const confirmBtn = within(dialog).getByRole('button', { name: /confirm booking/i });

    // Zero is invalid
    await user.clear(quantityInput);
    await user.type(quantityInput, '0');
    await user.click(confirmBtn);
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      /positive whole number|at least 1/i
    );
    expect(countNonDiscoveryCalls(fetchMock)).toBe(1);

    // Non-integer decimal is invalid
    await user.clear(quantityInput);
    await user.type(quantityInput, '1.5');
    await user.click(confirmBtn);
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/whole number/i);
    expect(countNonDiscoveryCalls(fetchMock)).toBe(1);

    // Exceeding available seats (4) is invalid
    await user.clear(quantityInput);
    await user.type(quantityInput, '5');
    await user.click(confirmBtn);
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      /cannot exceed|available seats|only 4/i
    );
    expect(countNonDiscoveryCalls(fetchMock)).toBe(1);
  });

  it('sends a POST request to /api/events/:id/book with tickets and JWT token on confirm', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }),
      createJsonResponse(
          {
            booking: {
              id: 101,
              userId: 1,
              eventId: 1,
              ticketCount: 2,
              totalPrice: 150,
              bookingDate: '2027-01-10T10:00:00.000Z',
              status: 'confirmed',
            },
          },
          201
        ),
      createJsonResponse({
          events: [
            { ...sampleEvents[0], availableSeats: 2 },
            sampleEvents[1],
            sampleEvents[2],
          ],
        }));

    const dialog = await openBookingModalForFirstEvent(user);
    await user.click(within(dialog).getByRole('button', { name: /increase quantity/i }));
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/events/1/book',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-jwt-token-123',
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({ tickets: 2 }),
        })
      );
    });
  });

  it('shows a loading state and prevents duplicate submissions while booking is in flight', async () => {
    const user = userEvent.setup();
    let resolveBooking!: (value: Response) => void;

    queueAssessment(createJsonResponse({ events: sampleEvents }),
      new Promise<Response>((resolve) => {
          resolveBooking = resolve;
        }),
      createJsonResponse({
          events: [
            { ...sampleEvents[0], availableSeats: 3 },
            sampleEvents[1],
            sampleEvents[2],
          ],
        }));

    const dialog = await openBookingModalForFirstEvent(user);
    const confirmBtn = within(dialog).getByRole('button', { name: /confirm booking/i });

    await user.click(confirmBtn);

    expect(confirmBtn).toBeDisabled();
    expect(confirmBtn).toHaveTextContent(/booking|confirming/i);

    // Clicking again while request is pending must not trigger a second POST
    await user.click(confirmBtn);
    const bookingCalls = fetchMock.mock.calls.filter(([url]) => url === '/api/events/1/book');
    expect(bookingCalls).toHaveLength(1);

    resolveBooking(
      createJsonResponse(
        {
          booking: {
            id: 102,
            userId: 1,
            eventId: 1,
            ticketCount: 1,
            totalPrice: 75,
            bookingDate: '2027-01-10T10:00:00.000Z',
            status: 'confirmed',
          },
        },
        201
      )
    );

    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();
  });

  it('shows a confirmation message and refreshes available seats from the backend after booking', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }),
      createJsonResponse(
          {
            booking: {
              id: 103,
              userId: 1,
              eventId: 1,
              ticketCount: 2,
              totalPrice: 150,
              bookingDate: '2027-01-10T10:00:00.000Z',
              status: 'confirmed',
            },
          },
          201
        ),
      createJsonResponse({
          events: [
            { ...sampleEvents[0], availableSeats: 2 },
            sampleEvents[1],
            sampleEvents[2],
          ],
        }));

    const dialog = await openBookingModalForFirstEvent(user);
    await user.click(within(dialog).getByRole('button', { name: /increase quantity/i }));
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();

    await waitFor(() => {
      const updatedCard = screen.getByTestId('event-card-1');
      expect(within(updatedCard).getByText(/2 seats left/i)).toBeInTheDocument();
    });

    // Ensure seats were refreshed from backend GET /api/events
    const assessmentCalls = nonDiscoveryCalls(fetchMock);
    expect(assessmentCalls).toHaveLength(3);
    expect(assessmentCalls[2][0]).toBe('/api/events');
  });

  it('displays the backend error on failed booking without changing available seats locally', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }),
      createJsonResponse({ error: 'Not enough available seats for this event' }, 409));

    const dialog = await openBookingModalForFirstEvent(user);
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /not enough available seats for this event/i
    );

    const card = screen.getByTestId('event-card-1');
    expect(within(card).getByText(/4 seats left/i)).toBeInTheDocument();
    expect(countNonDiscoveryCalls(fetchMock)).toBe(2);
  });

  it('allows users to close the modal without booking', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }));

    const dialog = await openBookingModalForFirstEvent(user);
    await user.click(within(dialog).getByRole('button', { name: /cancel|close/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(countNonDiscoveryCalls(fetchMock)).toBe(1);
  });

  it('prevents booking sold-out and started events', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }));

    renderEventsPage();
    await screen.findByText('Neon Skyline Concert');

    const soldOutButton = within(screen.getByTestId('event-card-2')).getByRole('button', {
      name: /sold out|book tickets/i,
    });
    const startedButton = within(screen.getByTestId('event-card-3')).getByRole('button', {
      name: /event started|book tickets/i,
    });

    expect(soldOutButton).toBeDisabled();
    expect(startedButton).toBeDisabled();

    await user.click(soldOutButton);
    await user.click(startedButton);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(countNonDiscoveryCalls(fetchMock)).toBe(1);
  });

  it('renders a compact confirmation panel with YOU\'RE IN!, ticket stub, side-by-side share/save, and dismiss control', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }),
      createJsonResponse(
          {
            booking: {
              id: 555,
              userId: 1,
              eventId: 1,
              ticketCount: 1,
              totalPrice: 75,
              bookingDate: '2027-01-10T10:00:00.000Z',
              status: 'confirmed',
            },
          },
          201
        ),
      createJsonResponse({ events: sampleEvents }));

    const dialog = await openBookingModalForFirstEvent(user);
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    const confirmation = await screen.findByTestId('booking-confirmation-panel');
    expect(
      within(confirmation).getByRole('heading', { name: /you're in!/i })
    ).toBeInTheDocument();
    expect(within(confirmation).getByText(/booking confirmed/i)).toBeInTheDocument();

    const ticket = within(confirmation).getByTestId('confirmed-ticket-reveal');
    expect(ticket).toHaveTextContent('#555');
    expect(ticket).toHaveTextContent(/Neon Skyline Concert/i);
    expect(ticket).toHaveTextContent(/Grand Arena/i);
    expect(ticket).toHaveTextContent(/₹75\.00/);

    const shareRow = within(confirmation).getByTestId('booking-confirmation-share-row');
    expect(shareRow.className).toMatch(/grid-cols-2/);
    expect(within(shareRow).getByRole('button', { name: /share ticket/i })).toBeInTheDocument();
    expect(within(shareRow).getByRole('button', { name: /save ticket/i })).toBeInTheDocument();

    expect(
      within(confirmation).getByRole('button', { name: /view my bookings/i })
    ).toBeInTheDocument();
    expect(within(confirmation).getByRole('button', { name: /dismiss dialog/i })).toBeInTheDocument();
  });
});
