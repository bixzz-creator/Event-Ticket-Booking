import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { createJsonResponse, discoveryActivityResponse } from './mockDiscoveryApis';

function seedAuthenticatedSession(user: {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
}) {
  localStorage.setItem('eventhub_token', 'mock-jwt-token');
  localStorage.setItem('eventhub_user', JSON.stringify(user));
}

describe('EventHub authentication pages and navigation', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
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


  function renderAt(initialPath: string) {
    return render(
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    );
  }

  describe('Registration form validation (/register)', () => {
    it('shows validation errors when submitting empty registration fields', async () => {
      const user = userEvent.setup();
      renderAt('/register');

      await user.click(screen.getByRole('button', { name: /create account/i }));

      expect(screen.getByText(/name is required/i)).toBeInTheDocument();
      expect(screen.getByText(/valid email/i)).toBeInTheDocument();
      expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('shows validation error for an invalid email address', async () => {
      const user = userEvent.setup();
      renderAt('/register');

      await user.type(screen.getByLabelText(/full name/i), 'Alice Johnson');
      await user.type(screen.getByLabelText(/email/i), 'invalid-email');
      await user.type(screen.getByLabelText(/password/i), 'Password123');
      await user.click(screen.getByRole('button', { name: /create account/i }));

      expect(screen.getByText(/valid email/i)).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('suggests gmail.com for a common typo and does not submit until the address is corrected', async () => {
      const user = userEvent.setup();
      renderAt('/register');

      await user.type(screen.getByLabelText(/full name/i), 'Merina');
      await user.type(screen.getByLabelText(/email/i), 'merina@gamil.com');
      await user.type(screen.getByLabelText(/password/i), 'Password123');
      await user.click(screen.getByRole('button', { name: /create account/i }));

      expect(screen.getByRole('status')).toHaveTextContent(/did you mean gmail\.com/i);
      expect(screen.getByText(/does not verify that you own this email/i)).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: /use gmail\.com/i }));
      expect(screen.getByLabelText(/email/i)).toHaveValue('merina@gmail.com');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('registers a legitimate custom email domain without a typo suggestion', async () => {
      const user = userEvent.setup();
      queueAssessment(
        createJsonResponse(
          {
            user: {
              id: 2,
              name: 'Merina',
              email: 'merina@myvenue.in',
              role: 'user',
            },
          },
          201
        )
      );

      renderAt('/register');
      await user.type(screen.getByLabelText(/full name/i), 'Merina');
      await user.type(screen.getByLabelText(/email/i), 'merina@myvenue.in');
      await user.type(screen.getByLabelText(/password/i), 'Password123');
      await user.click(screen.getByRole('button', { name: /create account/i }));

      expect(screen.queryByText(/did you mean/i)).not.toBeInTheDocument();
      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/auth/register',
          expect.objectContaining({ method: 'POST' })
        );
      });
    });

    it('shows validation error when password has fewer than 8 characters', async () => {
      const user = userEvent.setup();
      renderAt('/register');

      await user.type(screen.getByLabelText(/full name/i), 'Alice Johnson');
      await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
      await user.type(screen.getByLabelText(/password/i), 'short7');
      await user.click(screen.getByRole('button', { name: /create account/i }));

      expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('submits valid registration data to the API and redirects to login', async () => {
      const user = userEvent.setup();
      queueAssessment(createJsonResponse(
          {
            user: {
              id: 1,
              name: 'Alice Johnson',
              email: 'alice@example.com',
              role: 'user',
            },
          },
          201
        ));

      renderAt('/register');

      await user.type(screen.getByLabelText(/full name/i), 'Alice Johnson');
      await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
      await user.type(screen.getByLabelText(/password/i), 'Password123');
      await user.click(screen.getByRole('button', { name: /create account/i }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/auth/register',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });

      expect(await screen.findByRole('heading', { name: /login/i })).toBeInTheDocument();
    });
  });

  describe('Login form validation and submission (/login)', () => {
    it('shows validation errors when submitting empty login fields', async () => {
      const user = userEvent.setup();
      renderAt('/login');

      await user.click(screen.getByRole('button', { name: /login/i }));

      expect(screen.getByText(/email is required/i)).toBeInTheDocument();
      expect(screen.getByText(/password is required/i)).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('logs in successfully, saves session, and navigates to events page', async () => {
      const user = userEvent.setup();
      queueAssessment(createJsonResponse({
            token: 'valid-jwt-token',
            user: {
              id: 1,
              name: 'Alice Johnson',
              email: 'alice@example.com',
              role: 'user',
            },
          }),
      createJsonResponse({ events: [] }));

      renderAt('/login');

      await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
      await user.type(screen.getByLabelText(/password/i), 'Password123');
      await user.click(screen.getByRole('button', { name: /login/i }));

      await waitFor(() => {
        expect(localStorage.getItem('eventhub_token')).toBe('valid-jwt-token');
      });

      expect(await screen.findByRole('heading', { name: /upcoming events/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument();
    });

    it('shows an error message on failed login and stays on login page', async () => {
      const user = userEvent.setup();
      queueAssessment(createJsonResponse({ error: 'Invalid email or password' }, 401));

      renderAt('/login');

      await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
      await user.type(screen.getByLabelText(/password/i), 'WrongPassword');
      await user.click(screen.getByRole('button', { name: /login/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent(/invalid email or password/i);
      expect(localStorage.getItem('eventhub_token')).toBeNull();
      expect(screen.getByRole('heading', { name: /login/i })).toBeInTheDocument();
    });
  });

  describe('Logout', () => {
    it('clears the user session and returns to the public landing page when logging out', async () => {
      const user = userEvent.setup();
      seedAuthenticatedSession({
        id: 1,
        name: 'Alice Johnson',
        email: 'alice@example.com',
        role: 'user',
      });
      queueAssessment(createJsonResponse({ events: [] }));

      renderAt('/events');

      const logoutButton = await screen.findByRole('button', { name: /logout/i });
      await user.click(logoutButton);

      expect(localStorage.getItem('eventhub_token')).toBeNull();
      expect(localStorage.getItem('eventhub_user')).toBeNull();
      await waitFor(() => {
        expect(screen.getByTestId('landing-page')).toBeInTheDocument();
      });
    });
  });

  describe('Protected routes and admin-only navigation', () => {
    it.each(['/events', '/bookings', '/admin'])(
      'redirects unauthenticated user from %s to /login',
      async (protectedPath) => {
        renderAt(protectedPath);

        expect(await screen.findByRole('heading', { name: /login/i })).toBeInTheDocument();
      }
    );

    it('hides admin navigation for normal users and blocks access to /admin', async () => {
      seedAuthenticatedSession({
        id: 2,
        name: 'Normal User',
        email: 'user@example.com',
        role: 'user',
      });
      fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        const discovery = discoveryActivityResponse(url);
        if (discovery) return discovery;
        return createJsonResponse({ events: [] });
      });

      renderAt('/admin');

      expect(await screen.findByRole('heading', { name: /upcoming events/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /events/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /my bookings/i })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();
    });

    it('shows admin navigation for admin users and allows access to /admin', async () => {
      seedAuthenticatedSession({
        id: 1,
        name: 'Site Admin',
        email: 'admin@example.com',
        role: 'admin',
      });
      fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        const discovery = discoveryActivityResponse(url);
        if (discovery) return discovery;
        return createJsonResponse({ events: [] });
      });

      renderAt('/admin');

      expect(await screen.findByRole('heading', { name: /admin dashboard/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /events/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /my bookings/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /admin/i })).toBeInTheDocument();
    });
  });
});
