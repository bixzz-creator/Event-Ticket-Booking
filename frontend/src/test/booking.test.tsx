import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { countNonDiscoveryCalls, discoveryActivityResponse } from './mockDiscoveryApis';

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
    const confirmBtn = within(dialog).getByRole('button', { name: /continue to checkout/i });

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

  it('opens demo checkout for the selected quantity and does not book before payment', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }));

    const dialog = await openBookingModalForFirstEvent(user);
    await user.click(within(dialog).getByRole('button', { name: /increase quantity/i }));
    await user.click(within(dialog).getByRole('button', { name: /continue to checkout/i }));

    expect(await screen.findByRole('heading', { name: /checkout/i })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const bookingCalls = fetchMock.mock.calls.filter(([url]) => String(url) === '/api/events/1/book');
    expect(bookingCalls).toHaveLength(0);
  });

  it('does not create a booking or change seat counts when leaving the quantity modal', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }));

    const dialog = await openBookingModalForFirstEvent(user);
    await user.click(within(dialog).getByRole('button', { name: /continue to checkout/i }));

    expect(await screen.findByRole('heading', { name: /checkout/i })).toBeInTheDocument();
    const bookingCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes('/book'));
    expect(bookingCalls).toHaveLength(0);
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

  it('keeps the direct booking endpoint out of the general-admission quantity step', async () => {
    const user = userEvent.setup();
    queueAssessment(createJsonResponse({ events: sampleEvents }));

    const dialog = await openBookingModalForFirstEvent(user);
    await user.click(within(dialog).getByRole('button', { name: /continue to checkout/i }));

    expect(await screen.findByRole('heading', { name: /checkout/i })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/events/1/book')).toBe(false);
  });
});
