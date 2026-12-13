export function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function isDiscoveryOrActivityUrl(url: string): boolean {
  return (
    url.includes('/api/discovery/') ||
    url.includes('/api/me/') ||
    url.includes('/api/notifications') ||
    url.includes('/api/support/') ||
    url.includes('/api/events/browse') ||
    (url.includes('/api/events/') && url.includes('/seats')) ||
    (url.includes('/api/events/') && url.includes('/categories')) ||
    url.includes('/api/checkout/')
  );
}

export function discoveryActivityResponse(url: string): Response | null {
  if (!isDiscoveryOrActivityUrl(url)) {
    return null;
  }

  if (url.includes('/api/notifications/unread-count')) {
    return createJsonResponse({ unreadCount: 0 });
  }

  if (url.includes('/api/notifications')) {
    return createJsonResponse({ notifications: [], updatedCount: 0, logs: [], notice: 'simulated' });
  }

  if (url.includes('/api/support/faqs')) {
    return createJsonResponse({ faqs: [] });
  }

  if (url.includes('/api/support/tickets')) {
    return createJsonResponse({ tickets: [] });
  }

  if (url.includes('/api/support/chatbot')) {
    return createJsonResponse({
      reply: 'Demo chatbot fallback',
      matchedRule: 'fallback',
      notice: 'EventHub demo chatbot',
    });
  }

  if (url.includes('/api/discovery/feeds')) {
    return createJsonResponse({
      featured: [],
      trending: [],
      popular: [],
      upcoming: [],
      recommended: [],
      free: [],
    });
  }

  if (url.includes('/api/discovery/cities') || url.includes('/api/discovery/public-highlights')) {
    return createJsonResponse({
      cities: [],
      categories: [],
      featured: [],
      trending: [],
      upcoming: [],
    });
  }

  if (url.includes('/api/discovery/suggestions')) {
    return createJsonResponse({ suggestions: [] });
  }

  if (url.includes('/api/events/browse')) {
    return createJsonResponse({ items: [], page: 1, pageSize: 12, total: 0, hasMore: false });
  }

  if (url.includes('/api/events/') && url.includes('/seats')) {
    return createJsonResponse({ seatingMode: 'ga', seats: [] });
  }

  if (url.includes('/api/events/') && url.includes('/categories')) {
    return createJsonResponse({ categories: [] });
  }

  if (url.includes('/api/checkout/')) {
    return createJsonResponse({
      notice: 'EventHub demo checkout — no real money is deducted',
      methods: [],
      accounts: [],
    });
  }

  return createJsonResponse({ items: [] });
}

type FetchMockLike = {
  mockImplementation: (
    impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  ) => unknown;
  mock: { calls: unknown[][] };
};

export function nonDiscoveryCalls(fetchMock: Pick<FetchMockLike, 'mock'>) {
  return fetchMock.mock.calls.filter(([url]) => !isDiscoveryOrActivityUrl(String(url)));
}

export function countNonDiscoveryCalls(fetchMock: Pick<FetchMockLike, 'mock'>) {
  return nonDiscoveryCalls(fetchMock).length;
}

/**
 * Wraps a fetch mock so Phase 1 discovery/activity calls never consume
 * assessment booking/event response queues.
 */
export function installCompatibleFetchMock(
  fetchMock: FetchMockLike,
  assessmentHandler: (url: string, init?: RequestInit) => Response | Promise<Response>
): void {
  fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const discovery = discoveryActivityResponse(url);
    if (discovery) {
      return discovery;
    }
    return assessmentHandler(url, init);
  });
}
