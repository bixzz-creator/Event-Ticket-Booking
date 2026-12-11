import { FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AUTH_INPUT_CLASS,
  AUTH_LABEL_CLASS,
  AuthCardLayout,
} from '../components/AuthCardLayout';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage, loginApi } from '../services/api';

interface LoginLocationState {
  successMessage?: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state ?? null) as LoginLocationState | null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validate(): boolean {
    const errors: { email?: string; password?: string } = {};

    if (!email.trim()) {
      errors.email = 'Email is required';
    }
    if (!password) {
      errors.password = 'Password is required';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError('');

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await loginApi({
        email: email.trim(),
        password,
      });

      login(response.token, response.user);
      navigate('/events', { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Unable to sign in. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCardLayout
      eyebrow="EventHub Access"
      title="Sign In"
      subtitle="Welcome back. Sign in to explore upcoming events and manage your tickets."
    >
      {locationState?.successMessage && (
        <div
          role="status"
          className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200"
        >
          {locationState.successMessage}
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
        <div>
          <label htmlFor="login-email" className={AUTH_LABEL_CLASS}>
            Email
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={AUTH_INPUT_CLASS}
          />
          {fieldErrors.email && (
            <p className="mt-1.5 text-xs font-medium text-rose-400">{fieldErrors.email}</p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className={AUTH_LABEL_CLASS}>
            Password
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className={AUTH_INPUT_CLASS}
          />
          {fieldErrors.password && (
            <p className="mt-1.5 text-xs font-medium text-rose-400">{fieldErrors.password}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-orange-500 px-4 py-3 text-sm font-bold text-black shadow-lg shadow-orange-500/25 transition-all hover:bg-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-60 cursor-pointer"
        >
          {isSubmitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-zinc-400">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="font-semibold text-orange-400 hover:text-orange-300">
          Create an account
        </Link>
      </p>
    </AuthCardLayout>
  );
}
