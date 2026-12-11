import { FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AUTH_INPUT_CLASS, AUTH_LABEL_CLASS, AuthCardLayout } from '../components/AuthCardLayout';
import { Button } from '../components/Button';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage, loginApi } from '../services/api';

interface LocationState {
  successMessage?: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validate(): boolean {
    const errors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = 'Email is required.';
    }
    if (!password) {
      errors.password = 'Password is required.';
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
      navigate('/events', {
        replace: true,
        state: { justLoggedIn: true },
      });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Unable to log in. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCardLayout
      variant="login"
      eyebrow="Member Access"
      titlePrefix="Account"
      titleHighlight="Login"
      subtitle="Log in to browse upcoming events and manage your tickets."
    >
      {state?.successMessage && (
        <div
          role="status"
          className="mt-4 rounded-[5px] border-[1.5px] border-[#0D5C63] bg-[#0D5C63]/10 px-3.5 py-2.5 text-sm font-medium text-[#0D5C63]"
        >
          {state.successMessage}
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="mt-4 rounded-[5px] border-[1.5px] border-[#B91C1C] bg-[#FEF2F2] px-3.5 py-2.5 text-sm font-medium text-[#991B1B]"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
        <div>
          <label htmlFor="login-email" className={AUTH_LABEL_CLASS}>
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            aria-invalid={Boolean(fieldErrors.email)}
            className={AUTH_INPUT_CLASS}
          />
          {fieldErrors.email && (
            <p className="mt-1 text-xs font-semibold text-[#B91C1C]">{fieldErrors.email}</p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className={AUTH_LABEL_CLASS}>
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            aria-invalid={Boolean(fieldErrors.password)}
            className={AUTH_INPUT_CLASS}
          />
          {fieldErrors.password && (
            <p className="mt-1 text-xs font-semibold text-[#B91C1C]">{fieldErrors.password}</p>
          )}
        </div>

        <div className="pt-1">
          <Button type="submit" variant="primary" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Logging in...' : 'Login'}
          </Button>
        </div>
      </form>

      <p className="mt-5 text-center text-sm text-[#555861]">
        Don&apos;t have an account?{' '}
        <Link
          to="/register"
          className="font-semibold text-[#0D5C63] underline decoration-[#0D5C63]/40 underline-offset-4 hover:text-[#121316]"
        >
          Create an account
        </Link>
      </p>
    </AuthCardLayout>
  );
}
