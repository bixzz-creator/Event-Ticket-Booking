import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="current-pathname">{location.pathname}</span>;
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function seedAuthenticatedSession(user: {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
}) {
  localStorage.setItem('eventhub_token', 'mock-jwt-token');
  localStorage.setItem('eventhub_user', JSON.stringify(user));
}

describe('Public landing page and root routing regression suite', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/discovery/public-highlights')) {
        return createJsonResponse({
          featured: [],
          trending: [],
          upcoming: [],
          categories: [],
          cities: [],
        });
      }
      if (url.includes('/api/events') || url.includes('/api/me/') || url.includes('/api/discovery/')) {
        return createJsonResponse({
          events: [],
          items: [],
          featured: [],
          trending: [],
          popular: [],
          upcoming: [],
          recommended: [],
          free: [],
          cities: [],
          suggestions: [],
        });
      }
      return createJsonResponse({ error: `Unhandled ${url}` }, 500);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderAt(initialPath: string) {
    return render(
      <MemoryRouter initialEntries={[initialPath]}>
        <LocationProbe />
        <AppRoutes />
      </MemoryRouter>
    );
  }

  it('displays the public landing page at "/" for an unauthenticated guest without redirecting to /login', () => {
    renderAt('/');

    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
    const heroHeading = screen.getByRole('heading', { level: 1 });
    expect(heroHeading).toHaveTextContent(/your city/i);
    expect(heroHeading).toHaveTextContent(/your events/i);
    expect(heroHeading).toHaveTextContent(/moments/i);
    expect(screen.queryByRole('heading', { name: /account login/i })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/discovery/public-highlights',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('stays on "/" across a fresh reload / incognito session with empty storage', () => {
    localStorage.clear();
    const firstRender = renderAt('/');
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
    firstRender.unmount();

    // Simulate reloading "/" in an incognito browser session
    localStorage.clear();
    renderAt('/');
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
  });

  it('renders landing page sections (hero CTA, marquee, categories, How It Works, final CTA) with no fake stats or app links', () => {
    renderAt('/');

    expect(screen.getByTestId('landing-hero-cta')).toBeInTheDocument();
    expect(screen.getByTestId('category-marquee')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /explore by.*category/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /how it.*works/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /discover/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /book/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /experience/i })).toBeInTheDocument();

    // Ensure no app-store download links or QR code prompts exist
    expect(screen.queryByText(/scan to download/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/app store/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/google play/i)).not.toBeInTheDocument();
  });

  it('lets guests freely choose Sign In or Create Account from the navbar without auto-login redirect', async () => {
    const user = userEvent.setup();
    renderAt('/');

    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(nav).toHaveTextContent(/sign in/i);
    expect(nav).toHaveTextContent(/create account/i);
    expect(screen.queryByRole('heading', { name: /account login/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /^sign in$/i }));
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/login');
    expect(await screen.findByRole('heading', { name: /login/i })).toBeInTheDocument();

    // Guests can return to the public landing page and choose Create Account instead
    const homeLink = screen.getByRole('link', { name: /eventhub/i });
    await user.click(homeLink);
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();

    const landingNav = screen.getByRole('navigation', { name: /main navigation/i });
    await user.click(within(landingNav).getByRole('link', { name: /create account/i }));
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/register');
    expect(await screen.findByRole('heading', { name: /create account/i })).toBeInTheDocument();
  });

  it('never auto-redirects an unauthenticated visit to "/" toward /login', () => {
    renderAt('/');
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /account login/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('current-pathname')).toHaveTextContent('/');
  });

  it('routes guests from the hero Explore Events / Get Your Tickets CTA to /login', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByTestId('landing-hero-cta'));
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/login');
    expect(await screen.findByRole('heading', { name: /login/i })).toBeInTheDocument();
  });

  it('renders "/" for authenticated users and routes the hero CTA directly to /events', async () => {
    const user = userEvent.setup();
    seedAuthenticatedSession({
      id: 7,
      name: 'Maya Lin',
      email: 'maya@example.com',
      role: 'user',
    });
    fetchMock.mockResolvedValueOnce(createJsonResponse({ events: [] }));

    renderAt('/');

    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();

    await user.click(screen.getByTestId('landing-hero-cta'));
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/events');
    expect(
      await screen.findByRole('heading', { level: 1, name: /upcoming\s+events/i })
    ).toBeInTheDocument();
  });

  it('keeps /events, /bookings, and /admin strictly protected for guests', async () => {
    for (const protectedPath of ['/events', '/bookings', '/admin']) {
      const view = renderAt(protectedPath);
      expect(screen.getByTestId('current-pathname')).toHaveTextContent('/login');
      expect(await screen.findByRole('heading', { name: /login/i })).toBeInTheDocument();
      view.unmount();
    }
  });

  it('returns users to the public landing page "/" upon logout', async () => {
    const user = userEvent.setup();
    seedAuthenticatedSession({
      id: 9,
      name: 'Sam Patel',
      email: 'sam@example.com',
      role: 'user',
    });
    fetchMock.mockResolvedValueOnce(createJsonResponse({ events: [] }));

    renderAt('/events');

    const logoutButton = await screen.findByRole('button', { name: /logout/i });
    await user.click(logoutButton);

    expect(localStorage.getItem('eventhub_token')).toBeNull();
    await waitFor(() => {
      expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    });
    expect(await screen.findByTestId('landing-page')).toBeInTheDocument();
  });
});
