import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AUTH_INPUT_CLASS, AUTH_LABEL_CLASS, AuthCardLayout } from '../components/AuthCardLayout';
import { Button } from '../components/Button';
import { getErrorMessage, registerApi } from '../services/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterPage() {
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validate(): boolean {
    const errors: { name?: string; email?: string; password?: string } = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      errors.name = 'Name is required.';
    }
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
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
      await registerApi({
        name: name.trim(),
        email: email.trim(),
        password,
      });

      navigate('/login', {
        replace: true,
        state: { successMessage: 'Account created successfully! Please log in.' },
      });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Unable to create account. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCardLayout
      variant="register"
      eyebrow="Get Started"
      titlePrefix="Create"
      titleHighlight="Account"
      subtitle="Join free to discover concerts, sports, comedy, and live shows."
    >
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
          <label htmlFor="register-name" className={AUTH_LABEL_CLASS}>
            Full Name
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alice Johnson"
            aria-invalid={Boolean(fieldErrors.name)}
            className={AUTH_INPUT_CLASS}
          />
          {fieldErrors.name && (
            <p className="mt-1 text-xs font-semibold text-[#B91C1C]">{fieldErrors.name}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-email" className={AUTH_LABEL_CLASS}>
            Email
          </label>
          <input
            id="register-email"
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
          <label htmlFor="register-password" className={AUTH_LABEL_CLASS}>
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            aria-invalid={Boolean(fieldErrors.password)}
            className={AUTH_INPUT_CLASS}
          />
          {fieldErrors.password && (
            <p className="mt-1 text-xs font-semibold text-[#B91C1C]">{fieldErrors.password}</p>
          )}
        </div>

        <div className="pt-1">
          <Button type="submit" variant="primary" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </Button>
        </div>
      </form>

      <p className="mt-5 text-center text-sm text-[#555861]">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-semibold text-[#0D5C63] underline decoration-[#0D5C63]/40 underline-offset-4 hover:text-[#121316]"
        >
          Login
        </Link>
      </p>
    </AuthCardLayout>
  );
}
