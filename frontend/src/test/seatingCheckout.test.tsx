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

const sampleSeat = {
  id: 11,
  eventId: 7,
  ticketCategoryId: 2,
  categoryCode: 'GOLD',
  section: 'A',
  rowLabel: '1',
  seatNumber: '1',
  status: 'available',
  isAccessible: false,
};

const sampleSeat2 = {
  ...sampleSeat,
  id: 12,
  seatNumber: '2',
};

describe('Phase 2/3 seating selection and demo checkout UI', () => {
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

  function installFetchRouter(
    handlers: Array<{ match: RegExp | string; response: Response | (() => Response) }>
  ) {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      const key = `${method} ${url}`;
      const handler = handlers.find((entry) => {
        if (typeof entry.match === 'string') {
          return key.includes(entry.match) || url.includes(entry.match);
        }
        return entry.match.test(key) || entry.match.test(url);
      });
      if (handler) {
        return typeof handler.response === 'function' ? handler.response() : handler.response;
      }

      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;

      throw new Error(`Unexpected fetch: ${key}`);
    });
  }

  it('lets users select seats, start a hold countdown, and open demo checkout', async () => {
    const user = userEvent.setup();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    installFetchRouter([
      {
        match: '/api/events/7/seats',
        response: createJsonResponse({
          seatingMode: 'reserved',
          seats: [sampleSeat, sampleSeat2],
        }),
      },
      {
        match: '/api/events/7/categories',
        response: createJsonResponse({
          categories: [
            {
              id: 2,
              eventId: 7,
              code: 'GOLD',
              name: 'Gold',
              price: 2000,
              capacity: 2,
              availableCount: 2,
              sortOrder: 1,
            },
          ],
        }),
      },
      {
        match: '/api/events/7/holds',
        response: createJsonResponse(
          {
            hold: {
              id: 55,
              userId: 1,
              eventId: 7,
              status: 'active',
              expiresAt,
              seatIds: [11, 12],
            },
          },
          201
        ),
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/events/7/select-seats']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: /select seats/i })).toBeInTheDocument();
    expect(screen.getByText(/demo checkout|temporary hold|5 minute/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /seat a-11/i }));
    await user.click(screen.getByRole('button', { name: /seat a-12/i }));
    await user.click(screen.getByRole('button', { name: /continue to checkout/i }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/events/7/holds'))).toBe(
        true
      );
    });

    expect(await screen.findByRole('heading', { name: /checkout/i })).toBeInTheDocument();
  });

  it('renders checkout summary, promo field, demo payment options and success confirmation', async () => {
    const user = userEvent.setup();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    installFetchRouter([
      {
        match: '/api/checkout/demo-methods',
        response: createJsonResponse({
          notice: 'EventHub demo checkout — no real money is deducted',
          methods: [
            { id: 'upi', label: 'UPI' },
            { id: 'card', label: 'Credit / Debit Card' },
            { id: 'netbanking', label: 'Net Banking' },
            { id: 'wallet', label: 'Wallet' },
          ],
          accounts: [
            {
              id: 'upi-success',
              method: 'upi',
              label: 'demo@eventhub (success)',
              outcome: 'success',
              hint: 'Predefined demo UPI ID',
            },
          ],
        }),
      },
      {
        match: '/api/checkout/preview',
        response: createJsonResponse({
          eventId: 7,
          holdId: 55,
          eventName: 'Checkout Showcase',
          venue: 'Metro Arena',
          eventDateTime: '2030-08-15T19:00:00.000Z',
          seats: [
            {
              seatId: 11,
              label: 'A-11',
              categoryCode: 'GOLD',
              categoryName: 'Gold',
              unitPrice: 2000,
            },
            {
              seatId: 12,
              label: 'A-12',
              categoryCode: 'GOLD',
              categoryName: 'Gold',
              unitPrice: 2000,
            },
          ],
          subtotal: 4000,
          discountAmount: 400,
          total: 3600,
          currency: 'INR',
          promoCode: 'EVENTHUB10',
          expiresAt,
        }),
      },
      {
        match: '/api/checkout/pay',
        response: createJsonResponse(
          {
            booking: {
              id: 901,
              userId: 1,
              eventId: 7,
              ticketCount: 2,
              totalPrice: 3600,
              bookingDate: '2026-05-01T10:00:00.000Z',
              status: 'confirmed',
            },
            payment: {
              id: 44,
              status: 'succeeded',
              method: 'upi',
              amount: 3600,
              currency: 'INR',
              transactionRef: 'EHDEMO-123',
              idempotencyKey: 'ui-key-1',
            },
            notice: 'EventHub demo checkout — no real money is deducted',
          },
          201
        ),
      },
      {
        match: '/api/bookings/me',
        response: createJsonResponse({
          bookings: [
            {
              id: 901,
              userId: 1,
              eventId: 7,
              ticketCount: 2,
              totalPrice: 3600,
              bookingDate: '2026-05-01T10:00:00.000Z',
              status: 'confirmed',
              eventCode: 'EVT-SHOW',
              eventName: 'Checkout Showcase',
              venue: 'Metro Arena',
              category: 'Music',
              eventDateTime: '2030-08-15T19:00:00.000Z',
              coverImageUrl: 'https://images.example.test/showcase.jpg',
              paymentSource: 'demo',
              refund: null,
            },
          ],
        }),
      },
      {
        match: '/api/tickets/me',
        response: createJsonResponse({
          tickets: [
            {
              ticketRef: 'EHTKT-SHOW901',
              qrPayload: 'EHTKT-SHOW901:abc',
              status: 'valid',
              bookingId: 901,
              seatLabel: 'A-11',
            },
          ],
        }),
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/checkout?eventId=7&holdId=55&promo=EVENTHUB10']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText(/no real money/i)).toBeInTheDocument();
    expect(screen.getByText(/Checkout Showcase/i)).toBeInTheDocument();
    expect(screen.getAllByText(/₹3,600\.00|₹3600/i).length).toBeGreaterThan(0);

    const promoInput = screen.getByLabelText(/promo code/i);
    expect(promoInput).toHaveValue('EVENTHUB10');

    await user.click(screen.getByRole('button', { name: /^UPI$/i }));
    await user.click(screen.getByRole('button', { name: /demo@eventhub/i }));
    await user.click(screen.getByRole('button', { name: /pay ₹|confirm demo payment/i }));

    expect(await screen.findByText(/you're in!|booking confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/EHDEMO-123/i)).toBeInTheDocument();
    expect(screen.getByText(/no real money was deducted/i)).toBeInTheDocument();
    const ticket = await screen.findByTestId('confirmation-ticket');
    expect(ticket).toHaveTextContent('Checkout Showcase');
    expect(ticket).toHaveTextContent('Metro Arena');
    expect(ticket).toHaveTextContent('A-11');
    expect(await screen.findByTestId('ticket-qr')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download png/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download pdf/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /share ticket/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view my bookings/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /browse events/i })).toBeInTheDocument();
  });

  it('checks out general admission only after demo payment and keeps failed payments from confirming', async () => {
    const user = userEvent.setup();
    let payCalls = 0;

    installFetchRouter([
      {
        match: '/api/checkout/demo-methods',
        response: createJsonResponse({
          notice: 'EventHub demo checkout — no real money is deducted',
          methods: [
            { id: 'upi', label: 'UPI' },
            { id: 'card', label: 'Credit / Debit Card' },
            { id: 'netbanking', label: 'Net Banking' },
            { id: 'wallet', label: 'Wallet' },
            { id: 'free', label: 'Free / Zero amount' },
          ],
          accounts: [
            {
              id: 'upi-fail',
              method: 'upi',
              label: 'fail@eventhub (failure)',
              outcome: 'failure',
              hint: 'Declines',
            },
            {
              id: 'upi-success',
              method: 'upi',
              label: 'demo@eventhub (success)',
              outcome: 'success',
              hint: 'Predefined demo UPI ID',
            },
            {
              id: 'card-success',
              method: 'card',
              label: 'Demo card •••• 1111 (success)',
              outcome: 'success',
              hint: 'Dummy card',
            },
            {
              id: 'netbanking-success',
              method: 'netbanking',
              label: 'DEMOBANK Net Banking (success)',
              outcome: 'success',
              hint: 'Demo bank',
            },
            {
              id: 'wallet-success',
              method: 'wallet',
              label: 'DEMOWALLET (success)',
              outcome: 'success',
              hint: 'Demo wallet',
            },
          ],
        }),
      },
      {
        match: '/api/checkout/preview',
        response: createJsonResponse({
          eventId: 3,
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
        }),
      },
      {
        match: '/api/checkout/pay',
        response: () => {
          payCalls += 1;
          if (payCalls === 1) {
            return createJsonResponse(
              { error: 'Demo payment declined by dummy account', notice: 'demo' },
              402
            );
          }
          return createJsonResponse(
            {
              booking: {
                id: 44,
                userId: 1,
                eventId: 3,
                ticketCount: 2,
                totalPrice: 150,
                bookingDate: '2027-01-10T10:00:00.000Z',
                status: 'confirmed',
              },
              payment: {
                id: 8,
                status: 'succeeded',
                method: 'card',
                amount: 150,
                currency: 'INR',
                transactionRef: 'EHDEMO-GA',
                idempotencyKey: 'ui-key',
              },
              notice: 'demo',
            },
            201
          );
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/checkout?eventId=3&quantity=2']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByTestId('checkout-ticket-quantity')).toHaveTextContent(/2 tickets/i);
    expect(screen.getByText(/subtotal/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/promo code/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^UPI$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /credit \/ debit card/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /net banking/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /wallet/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /fail@eventhub/i }));
    await user.click(screen.getByRole('button', { name: /pay ₹/i }));
    expect(await screen.findByText('Payment failed')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /you're in!/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /credit \/ debit card/i }));
    await user.click(screen.getByRole('button', { name: /retry demo payment/i }));
    await user.click(screen.getByRole('button', { name: /pay ₹/i }));
    expect(await screen.findByRole('heading', { name: /you're in!/i })).toBeInTheDocument();
    expect(screen.getByText(/EHDEMO-GA/i)).toBeInTheDocument();
    expect(screen.getByText(/booking confirmed\./i)).toBeInTheDocument();
  });
});
