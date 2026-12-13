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

describe('EventHub Help and Support page', () => {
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

  function renderAt(path = '/support') {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    );
  }

  function mockSupportApis() {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);

      if (url.includes('/api/notifications/unread-count')) {
        return createJsonResponse({ unreadCount: 0 });
      }

      if (url.includes('/api/support/faqs')) {
        const faqs = [
          {
            id: 1,
            category: 'Refunds',
            question: 'How do simulated refunds work?',
            answer: 'Request a refund before the event starts.',
            keywords: 'refund',
            sortOrder: 1,
          },
          {
            id: 2,
            category: 'Booking',
            question: 'How do I book tickets on EventHub?',
            answer: 'Browse events and book or select seats.',
            keywords: 'book',
            sortOrder: 2,
          },
        ];
        if (url.includes('q=refund') || url.includes('q%3Drefund')) {
          return createJsonResponse({ faqs: [faqs[0]] });
        }
        return createJsonResponse({ faqs });
      }

      if (url.includes('/api/support/chatbot') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}')) as { message?: string };
        return createJsonResponse({
          reply: `Demo reply for: ${body.message ?? ''}`,
          matchedRule: 'refund',
          notice: 'EventHub demo chatbot — local keyword rules only',
        });
      }

      if (url.includes('/api/support/tickets') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}')) as {
          subject?: string;
          message?: string;
        };
        return createJsonResponse(
          {
            ticket: {
              id: 99,
              userId: 1,
              subject: body.subject,
              status: 'open',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
              messages: [
                {
                  id: 1,
                  ticketId: 99,
                  senderUserId: 1,
                  senderRole: 'user',
                  body: body.message,
                  createdAt: '2026-01-01T00:00:00.000Z',
                },
              ],
            },
          },
          201
        );
      }

      if (url.includes('/api/support/tickets') && (!init?.method || init.method === 'GET')) {
        return createJsonResponse({
          tickets: [
            {
              id: 50,
              userId: 1,
              subject: 'Existing ticket',
              status: 'open',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
              messages: [],
            },
          ],
        });
      }

      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;

      throw new Error(`Unexpected fetch: ${url}`);
    });
  }

  it('renders searchable help FAQs and a support ticket form', async () => {
    mockSupportApis();
    const user = userEvent.setup();
    renderAt('/support');

    expect(await screen.findByTestId('support-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /help|support/i })).toBeInTheDocument();
    expect(await screen.findByText(/how do simulated refunds work/i)).toBeInTheDocument();

    const search = screen.getByLabelText(/search faqs/i);
    await user.clear(search);
    await user.type(search, 'refund');

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some((call) => String(call[0]).includes('/api/support/faqs'))
      ).toBe(true);
    });

    expect(screen.getByLabelText(/subject/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^message$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submit ticket/i })).toBeInTheDocument();
    expect(await screen.findByText(/existing ticket/i)).toBeInTheDocument();
  });

  it('submits a support ticket and answers chatbot questions', async () => {
    mockSupportApis();
    const user = userEvent.setup();
    renderAt('/support');

    await screen.findByTestId('support-page');

    await user.type(screen.getByLabelText(/subject/i), 'Need refund help');
    await user.type(screen.getByLabelText(/^message$/i), 'Please explain demo refunds.');
    await user.click(screen.getByRole('button', { name: /submit ticket/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).includes('/api/support/tickets') &&
            init?.method === 'POST' &&
            String(init.body).includes('Need refund help')
        )
      ).toBe(true);
    });

    const chatbot = await screen.findByTestId('support-chatbot');
    await user.type(within(chatbot).getByLabelText(/ask the demo chatbot/i), 'How do refunds work?');
    await user.click(within(chatbot).getByRole('button', { name: /send/i }));

    expect(await within(chatbot).findByText(/demo reply for/i)).toBeInTheDocument();
    expect(within(chatbot).getByText(/demo chatbot/i)).toBeInTheDocument();
  });

  it('exposes Support navigation for authenticated users', async () => {
    mockSupportApis();
    renderAt('/events');

    const nav = await screen.findByRole('navigation', { name: /main navigation/i });
    expect(within(nav).getByRole('link', { name: /^support$/i })).toHaveAttribute(
      'href',
      '/support'
    );
  });
});
