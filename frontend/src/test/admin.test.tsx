import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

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

function seedSession(role: 'admin' | 'user') {
  localStorage.setItem('eventhub_token', `${role}-jwt-token-999`);
  localStorage.setItem(
    'eventhub_user',
    JSON.stringify({
      id: role === 'admin' ? 1 : 2,
      name: role === 'admin' ? 'Site Admin' : 'Regular User',
      email: role === 'admin' ? 'admin@example.com' : 'user@example.com',
      role,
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
    availableSeats: 42,
  },
  {
    id: 2,
    eventCode: 'EVT-TECH-202',
    name: 'Future AI Summit',
    venue: 'Metro Convention Center',
    category: 'Technology',
    eventDateTime: '2027-08-20T09:00:00.000Z',
    ticketPrice: 0,
    availableSeats: 0,
  },
];

describe('EventHub Admin Dashboard (/admin)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderAdminPage() {
    return render(
      <MemoryRouter initialEntries={['/admin']}>
        <AppRoutes />
      </MemoryRouter>
    );
  }

  describe('access control and event listing', () => {
    it('redirects unauthenticated users to /login and non-admin users to /events', async () => {
      const { unmount } = renderAdminPage();
      expect(await screen.findByRole('heading', { name: /login/i })).toBeInTheDocument();
      unmount();

      seedSession('user');
      fetchMock.mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }));

      renderAdminPage();
      expect(await screen.findByRole('heading', { name: /upcoming events/i })).toBeInTheDocument();
    });

    it('fetches and displays events with full details, prices, and available seats for admin users', async () => {
      seedSession('admin');
      fetchMock.mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }));

      renderAdminPage();

      const row1 = await screen.findByTestId('admin-event-row-1');
      expect(within(row1).getByText('Neon Skyline Concert')).toBeInTheDocument();
      expect(within(row1).getByText('EVT-MUS-101')).toBeInTheDocument();
      expect(within(row1).getByText(/Grand Arena/i)).toBeInTheDocument();
      expect(within(row1).getByText('Music')).toBeInTheDocument();
      expect(within(row1).getByText(/₹75\.00/)).toBeInTheDocument();
      expect(within(row1).getByText(/42/)).toBeInTheDocument();

      const row2 = screen.getByTestId('admin-event-row-2');
      expect(within(row2).getByText('Future AI Summit')).toBeInTheDocument();
      expect(within(row2).getByText(/₹0\.00/)).toBeInTheDocument();

      expect(fetchMock).toHaveBeenCalledWith(
        '/api/events',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer admin-jwt-token-999',
          }),
        })
      );

      // Summary KPI cards reflect real backend counts (2 upcoming, 42 seats, 1 sold-out)
      const metricsSection = screen.getByRole('region', { name: /upcoming event metrics/i });
      expect(within(metricsSection).getByText('2')).toBeInTheDocument();
      expect(within(metricsSection).getByText('42')).toBeInTheDocument();
      expect(within(metricsSection).getByText('1')).toBeInTheDocument();
    });

    it('shows loading, empty, and API error states on the admin dashboard', async () => {
      seedSession('admin');
      let resolveFetch!: (value: Response) => void;
      fetchMock.mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
      );

      const { unmount } = renderAdminPage();
      expect(screen.getByRole('status')).toHaveTextContent(/loading upcoming events/i);

      resolveFetch(createJsonResponse({ events: [] }));
      expect(
        await screen.findByRole('heading', { name: /no upcoming events/i })
      ).toBeInTheDocument();
      expect(
        screen.getByText(/create your first concert, conference, or live show/i)
      ).toBeInTheDocument();
      unmount();

      fetchMock.mockResolvedValueOnce(
        createJsonResponse({ error: 'Database unavailable' }, 500)
      );
      renderAdminPage();
      expect(await screen.findByRole('alert')).toHaveTextContent(/database unavailable/i);
    });
  });

  describe('creating events and validation', () => {
    it('opens the Create Event modal and validates required, negative, and fractional fields', async () => {
      const user = userEvent.setup();
      seedSession('admin');
      fetchMock.mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }));

      renderAdminPage();
      await screen.findByTestId('admin-event-row-1');

      await user.click(screen.getByRole('button', { name: /create event/i }));
      const dialog = screen.getByRole('dialog');

      // Empty submission shows validation errors without calling POST /api/events
      await user.click(within(dialog).getByRole('button', { name: /save event|create event/i }));
      expect(within(dialog).getByRole('alert')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Fill text/date fields, then test negative price and fractional seats
      await user.type(within(dialog).getByLabelText(/event code/i), 'EVT-FREE-100');
      await user.type(within(dialog).getByLabelText(/event name/i), 'Community Meetup');
      await user.type(within(dialog).getByLabelText(/venue/i), 'City Hall');
      await user.selectOptions(within(dialog).getByLabelText(/category/i), 'Technology');
      await user.type(within(dialog).getByLabelText(/date & time|event date/i), '2027-10-15T18:00');

      const priceInput = within(dialog).getByLabelText(/ticket price/i);
      const seatsInput = within(dialog).getByLabelText(/available seats/i);

      await user.clear(priceInput);
      await user.type(priceInput, '-10');
      await user.clear(seatsInput);
      await user.type(seatsInput, '20');
      await user.click(within(dialog).getByRole('button', { name: /save event|create event/i }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/non-negative|0 or greater/i);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Reject negative seats
      await user.clear(priceInput);
      await user.type(priceInput, '0');
      await user.clear(seatsInput);
      await user.type(seatsInput, '-5');
      await user.click(within(dialog).getByRole('button', { name: /save event|create event/i }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/non-negative|0 or greater/i);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Reject fractional seats
      await user.clear(seatsInput);
      await user.type(seatsInput, '12.5');
      await user.click(within(dialog).getByRole('button', { name: /save event|create event/i }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/whole number/i);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('allows zero ticket price and zero seats and sends POST /api/events with JWT token', async () => {
      const user = userEvent.setup();
      seedSession('admin');

      const createdEvent: MockEvent = {
        id: 3,
        eventCode: 'EVT-FREE-001',
        name: 'Open Park Acoustic Night',
        venue: 'Central Lawn',
        category: 'Music',
        eventDateTime: '2027-11-05T18:30:00.000Z',
        ticketPrice: 0,
        availableSeats: 0,
      };

      fetchMock
        .mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }))
        .mockResolvedValueOnce(createJsonResponse({ event: createdEvent }, 201))
        .mockResolvedValueOnce(createJsonResponse({ events: [...sampleEvents, createdEvent] }));

      renderAdminPage();
      await screen.findByTestId('admin-event-row-1');

      await user.click(screen.getByRole('button', { name: /create event/i }));
      const dialog = screen.getByRole('dialog');

      await user.type(within(dialog).getByLabelText(/event code/i), 'EVT-FREE-001');
      await user.type(within(dialog).getByLabelText(/event name/i), 'Open Park Acoustic Night');
      await user.type(within(dialog).getByLabelText(/venue/i), 'Central Lawn');
      await user.selectOptions(within(dialog).getByLabelText(/category/i), 'Music');
      await user.type(within(dialog).getByLabelText(/date & time|event date/i), '2027-11-05T18:30');
      await user.clear(within(dialog).getByLabelText(/ticket price/i));
      await user.type(within(dialog).getByLabelText(/ticket price/i), '0');
      await user.clear(within(dialog).getByLabelText(/available seats/i));
      await user.type(within(dialog).getByLabelText(/available seats/i), '0');

      await user.click(within(dialog).getByRole('button', { name: /save event|create event/i }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/events',
          expect.objectContaining({
            method: 'POST',
            headers: expect.objectContaining({
              Authorization: 'Bearer admin-jwt-token-999',
              'Content-Type': 'application/json',
            }),
          })
        );
      });

      const postCall = fetchMock.mock.calls.find(
        ([url, opts]) => url === '/api/events' && opts?.method === 'POST'
      );
      expect(postCall).toBeDefined();
      const parsedBody = JSON.parse(String(postCall?.[1]?.body));
      expect(parsedBody).toEqual(
        expect.objectContaining({
          eventCode: 'EVT-FREE-001',
          name: 'Open Park Acoustic Night',
          venue: 'Central Lawn',
          category: 'Music',
          ticketPrice: 0,
          availableSeats: 0,
        })
      );
      // Admin datetime-local values are interpreted as IST wall clock → UTC storage
      expect(parsedBody.eventDateTime).toBe('2027-11-05T13:00:00.000Z');

      expect(await screen.findByText('Open Park Acoustic Night')).toBeInTheDocument();
    });

    it('displays duplicate event code errors from the backend without closing the modal', async () => {
      const user = userEvent.setup();
      seedSession('admin');

      fetchMock
        .mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }))
        .mockResolvedValueOnce(
          createJsonResponse({ error: 'Event code already exists' }, 409)
        );

      renderAdminPage();
      await screen.findByTestId('admin-event-row-1');

      await user.click(screen.getByRole('button', { name: /create event/i }));
      const dialog = screen.getByRole('dialog');

      await user.type(within(dialog).getByLabelText(/event code/i), 'EVT-MUS-101');
      await user.type(within(dialog).getByLabelText(/event name/i), 'Duplicate Code Show');
      await user.type(within(dialog).getByLabelText(/venue/i), 'Grand Arena');
      await user.selectOptions(within(dialog).getByLabelText(/category/i), 'Music');
      await user.type(within(dialog).getByLabelText(/date & time|event date/i), '2027-11-12T20:00');
      await user.type(within(dialog).getByLabelText(/ticket price/i), '45');
      await user.type(within(dialog).getByLabelText(/available seats/i), '50');

      await user.click(within(dialog).getByRole('button', { name: /save event|create event/i }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        /event code already exists/i
      );
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('prevents duplicate event creation submissions while saving is in flight', async () => {
      const user = userEvent.setup();
      seedSession('admin');

      let resolveCreate!: (value: Response) => void;
      const createdEvent: MockEvent = {
        id: 4,
        eventCode: 'EVT-ONCE-404',
        name: 'Single Submit Gala',
        venue: 'Opera Hall',
        category: 'Theater',
        eventDateTime: '2027-12-01T19:00:00.000Z',
        ticketPrice: 120,
        availableSeats: 80,
      };

      fetchMock
        .mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }))
        .mockReturnValueOnce(
          new Promise<Response>((resolve) => {
            resolveCreate = resolve;
          })
        )
        .mockResolvedValueOnce(createJsonResponse({ events: [...sampleEvents, createdEvent] }));

      renderAdminPage();
      await screen.findByTestId('admin-event-row-1');

      await user.click(screen.getByRole('button', { name: /create event/i }));
      const dialog = screen.getByRole('dialog');

      await user.type(within(dialog).getByLabelText(/event code/i), 'EVT-ONCE-404');
      await user.type(within(dialog).getByLabelText(/event name/i), 'Single Submit Gala');
      await user.type(within(dialog).getByLabelText(/venue/i), 'Opera Hall');
      await user.selectOptions(within(dialog).getByLabelText(/category/i), 'Theater');
      await user.type(within(dialog).getByLabelText(/date & time|event date/i), '2027-12-01T19:00');
      await user.type(within(dialog).getByLabelText(/ticket price/i), '120');
      await user.type(within(dialog).getByLabelText(/available seats/i), '80');

      const saveBtn = within(dialog).getByRole('button', { name: /save event|create event/i });
      await user.click(saveBtn);
      expect(saveBtn).toBeDisabled();
      await user.click(saveBtn);

      const postCalls = fetchMock.mock.calls.filter(
        ([url, opts]) => url === '/api/events' && opts?.method === 'POST'
      );
      expect(postCalls).toHaveLength(1);

      resolveCreate(createJsonResponse({ event: createdEvent }, 201));
      expect(await screen.findByText('Single Submit Gala')).toBeInTheDocument();
    });

    it('keeps a successful creation confirmed even if refreshing the events list fails', async () => {
      const user = userEvent.setup();
      seedSession('admin');

      const createdEvent: MockEvent = {
        id: 5,
        eventCode: 'EVT-SYNC-505',
        name: 'Resilient Refresh Event',
        venue: 'Skyline Hall',
        category: 'Business',
        eventDateTime: '2027-12-10T10:00:00.000Z',
        ticketPrice: 50,
        availableSeats: 30,
      };

      fetchMock
        .mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }))
        .mockResolvedValueOnce(createJsonResponse({ event: createdEvent }, 201))
        .mockResolvedValueOnce(createJsonResponse({ error: 'Temporary refresh outage' }, 500));

      renderAdminPage();
      await screen.findByTestId('admin-event-row-1');

      await user.click(screen.getByRole('button', { name: /create event/i }));
      const dialog = screen.getByRole('dialog');

      await user.type(within(dialog).getByLabelText(/event code/i), 'EVT-SYNC-505');
      await user.type(within(dialog).getByLabelText(/event name/i), 'Resilient Refresh Event');
      await user.type(within(dialog).getByLabelText(/venue/i), 'Skyline Hall');
      await user.selectOptions(within(dialog).getByLabelText(/category/i), 'Business');
      await user.type(within(dialog).getByLabelText(/date & time|event date/i), '2027-12-10T10:00');
      await user.type(within(dialog).getByLabelText(/ticket price/i), '50');
      await user.type(within(dialog).getByLabelText(/available seats/i), '30');

      await user.click(within(dialog).getByRole('button', { name: /save event|create event/i }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      const statusBanner = screen.getByRole('status');
      expect(statusBanner).toHaveTextContent(/created successfully/i);
      expect(statusBanner).toHaveTextContent(/refresh/i);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByTestId('admin-event-row-1')).toBeInTheDocument();
    });
  });

  describe('editing events', () => {
    it('opens Edit Event modal prefilled with existing details and sends PUT /api/events/:id', async () => {
      const user = userEvent.setup();
      seedSession('admin');

      const updatedEvent: MockEvent = {
        ...sampleEvents[0],
        name: 'Neon Skyline Concert VIP',
        venue: 'Grand Arena Main Stage',
        ticketPrice: 95,
      };

      fetchMock
        .mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }))
        .mockResolvedValueOnce(createJsonResponse({ event: updatedEvent }))
        .mockResolvedValueOnce(createJsonResponse({ events: [updatedEvent, sampleEvents[1]] }));

      renderAdminPage();
      const row1 = await screen.findByTestId('admin-event-row-1');

      await user.click(within(row1).getByRole('button', { name: /edit/i }));
      const dialog = screen.getByRole('dialog');

      expect(within(dialog).getByLabelText(/event code/i)).toHaveValue('EVT-MUS-101');
      expect(within(dialog).getByLabelText(/event name/i)).toHaveValue('Neon Skyline Concert');
      expect(within(dialog).getByLabelText(/venue/i)).toHaveValue('Grand Arena');
      expect(within(dialog).getByLabelText(/category/i)).toHaveValue('Music');
      expect(within(dialog).getByLabelText(/ticket price/i)).toHaveValue(75);
      expect(within(dialog).getByLabelText(/available seats/i)).toHaveValue(42);

      const nameInput = within(dialog).getByLabelText(/event name/i);
      const venueInput = within(dialog).getByLabelText(/venue/i);
      const priceInput = within(dialog).getByLabelText(/ticket price/i);

      await user.clear(nameInput);
      await user.type(nameInput, 'Neon Skyline Concert VIP');
      await user.clear(venueInput);
      await user.type(venueInput, 'Grand Arena Main Stage');
      await user.clear(priceInput);
      await user.type(priceInput, '95');

      await user.click(within(dialog).getByRole('button', { name: /save changes|update event/i }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/events/1',
          expect.objectContaining({
            method: 'PUT',
            headers: expect.objectContaining({
              Authorization: 'Bearer admin-jwt-token-999',
              'Content-Type': 'application/json',
            }),
          })
        );
      });

      const putCall = fetchMock.mock.calls.find(
        ([url, opts]) => url === '/api/events/1' && opts?.method === 'PUT'
      );
      const parsedBody = JSON.parse(String(putCall?.[1]?.body));
      expect(parsedBody).toEqual(
        expect.objectContaining({
          eventCode: 'EVT-MUS-101',
          name: 'Neon Skyline Concert VIP',
          venue: 'Grand Arena Main Stage',
          ticketPrice: 95,
          availableSeats: 42,
        })
      );

      expect(await screen.findByText('Neon Skyline Concert VIP')).toBeInTheDocument();
    });
  });

  describe('deleting events', () => {
    it('opens a confirmation modal, allows cancelling, and sends DELETE /api/events/:id on confirm', async () => {
      const user = userEvent.setup();
      seedSession('admin');

      fetchMock
        .mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }))
        .mockResolvedValueOnce(createJsonResponse({ message: 'Event deleted successfully' }))
        .mockResolvedValueOnce(createJsonResponse({ events: [sampleEvents[1]] }));

      renderAdminPage();
      const row1 = await screen.findByTestId('admin-event-row-1');

      // Open and cancel without deleting
      await user.click(within(row1).getByRole('button', { name: /delete/i }));
      const cancelDialog = screen.getByRole('dialog');
      expect(within(cancelDialog).getByText(/Neon Skyline Concert/i)).toBeInTheDocument();
      await user.click(within(cancelDialog).getByRole('button', { name: /cancel|keep event/i }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Open and confirm deletion
      await user.click(within(row1).getByRole('button', { name: /delete/i }));
      const confirmDialog = screen.getByRole('dialog');
      await user.click(
        within(confirmDialog).getByRole('button', { name: /confirm delete|delete event/i })
      );

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/events/1',
          expect.objectContaining({
            method: 'DELETE',
            headers: expect.objectContaining({
              Authorization: 'Bearer admin-jwt-token-999',
            }),
          })
        );
      });

      await waitFor(() => {
        expect(screen.queryByTestId('admin-event-row-1')).not.toBeInTheDocument();
      });
    });

    it('shows backend conflict error when deleting an event with existing bookings', async () => {
      const user = userEvent.setup();
      seedSession('admin');

      fetchMock
        .mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }))
        .mockResolvedValueOnce(
          createJsonResponse({ error: 'Cannot delete an event with existing bookings' }, 409)
        );

      renderAdminPage();
      const row1 = await screen.findByTestId('admin-event-row-1');

      await user.click(within(row1).getByRole('button', { name: /delete/i }));
      const dialog = screen.getByRole('dialog');
      await user.click(
        within(dialog).getByRole('button', { name: /confirm delete|delete event/i })
      );

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        /cannot delete an event with existing bookings/i
      );
      expect(screen.getByTestId('admin-event-row-1')).toBeInTheDocument();
    });
  });

  describe('adding seats', () => {
    it('opens Add Seats modal, validates positive whole numbers, and sends POST /api/events/:id/add-seats', async () => {
      const user = userEvent.setup();
      seedSession('admin');

      const updatedEvent: MockEvent = {
        ...sampleEvents[0],
        availableSeats: 67,
      };

      fetchMock
        .mockResolvedValueOnce(createJsonResponse({ events: sampleEvents }))
        .mockResolvedValueOnce(createJsonResponse({ event: updatedEvent }))
        .mockResolvedValueOnce(createJsonResponse({ events: [updatedEvent, sampleEvents[1]] }));

      renderAdminPage();
      const row1 = await screen.findByTestId('admin-event-row-1');

      await user.click(within(row1).getByRole('button', { name: /add seats/i }));
      const dialog = screen.getByRole('dialog');
      const seatsInput = within(dialog).getByLabelText(/seats to add|additional seats/i);
      const submitBtn = within(dialog).getByRole('button', { name: /confirm|add seats/i });

      // Invalid values rejected without calling API
      await user.clear(seatsInput);
      await user.type(seatsInput, '0');
      await user.click(submitBtn);
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/positive whole number/i);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await user.clear(seatsInput);
      await user.type(seatsInput, '4.5');
      await user.click(submitBtn);
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/whole number/i);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Valid positive integer
      await user.clear(seatsInput);
      await user.type(seatsInput, '25');
      await user.click(submitBtn);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/events/1/add-seats',
          expect.objectContaining({
            method: 'POST',
            headers: expect.objectContaining({
              Authorization: 'Bearer admin-jwt-token-999',
              'Content-Type': 'application/json',
            }),
            body: JSON.stringify({ seats: 25 }),
          })
        );
      });

      await waitFor(() => {
        expect(within(screen.getByTestId('admin-event-row-1')).getByText(/67/)).toBeInTheDocument();
      });
    });
  });
});
