import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { NotificationBell } from '../components/NotificationBell';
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

describe('EventHub notification bell', () => {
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

  function renderAt(path = '/events') {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    );
  }

  function mockNotificationApis(options?: {
    unreadCount?: number;
    notifications?: Array<{
      id: number;
      type: string;
      title: string;
      message: string;
      isRead: boolean;
    }>;
  }) {
    const unreadCount = options?.unreadCount ?? 2;
    const notifications = options?.notifications ?? [
      {
        id: 11,
        type: 'booking_confirmed',
        title: 'Booking confirmed',
        message: 'Your EventHub booking is confirmed.',
        isRead: false,
      },
      {
        id: 10,
        type: 'payment_success',
        title: 'Payment successful',
        message: 'Your demo payment succeeded.',
        isRead: false,
      },
    ];

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);

      if (url.includes('/api/notifications/unread-count')) {
        return createJsonResponse({ unreadCount });
      }

      if (url.includes('/api/notifications/read-all') && init?.method === 'POST') {
        return createJsonResponse({ updatedCount: unreadCount });
      }

      if (url.includes('/api/notifications/') && url.includes('/read') && init?.method === 'PATCH') {
        return createJsonResponse({
          notification: { ...notifications[0], isRead: true },
        });
      }

      if (
        url.includes('/api/notifications') &&
        !url.includes('unread-count') &&
        !url.includes('delivery-logs') &&
        (!init?.method || init.method === 'GET')
      ) {
        return createJsonResponse({ notifications });
      }

      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;

      if (url.includes('/api/events')) {
        return createJsonResponse({ events: [] });
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });
  }

  it('shows a notification bell with unread count in the navbar', async () => {
    mockNotificationApis({ unreadCount: 3 });
    renderAt('/events');

    const bell = await screen.findByTestId('notification-bell');
    expect(bell).toBeInTheDocument();
    expect(within(bell).getByTestId('notification-unread-count')).toHaveTextContent('3');
    const icon = bell.querySelector('svg');
    expect(icon?.getAttribute('class') ?? '').toContain('121316');
    expect(icon?.getAttribute('class') ?? '').not.toMatch(/FFFCF7|FFFFFF/i);
  });

  it('keeps the bell icon ink-colored on a light navigation bar', async () => {
    mockNotificationApis({ unreadCount: 1 });
    render(
      <MemoryRouter>
        <NotificationBell immersive={false} />
      </MemoryRouter>
    );

    const bell = await screen.findByTestId('notification-bell');
    const icon = bell.querySelector('svg');
    expect(icon?.getAttribute('class') ?? '').toContain('121316');
    expect(within(bell).getByTestId('notification-unread-count')).toHaveTextContent('1');
  });

  it('opens a dropdown of notifications and can mark all as read', async () => {
    mockNotificationApis({ unreadCount: 2 });
    const user = userEvent.setup();
    renderAt('/events');

    const bell = await screen.findByTestId('notification-bell');
    await user.click(within(bell).getByRole('button', { name: /notifications/i }));

    const panel = await screen.findByTestId('notification-dropdown');
    expect(within(panel).getByText(/booking confirmed/i)).toBeInTheDocument();
    expect(within(panel).getByText(/payment successful/i)).toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: /mark all as read/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).includes('/api/notifications/read-all') && init?.method === 'POST'
        )
      ).toBe(true);
    });
  });
});
