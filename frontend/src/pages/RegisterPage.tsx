import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AUTH_INPUT_CLASS, AUTH_LABEL_CLASS, AuthCardLayout } from '../components/AuthCardLayout';
import { Button } from '../components/Button';
import { getErrorMessage, registerApi } from '../services/api';
import { applyEmailDomainSuggestion, suggestEmailDomain } from '../utils/emailDomainSuggestion';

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
  const [acceptedTypoEmail, setAcceptedTypoEmail] = useState('');

  const domainSuggestion = suggestEmailDomain(email);
  const suggestionPending =
    domainSuggestion !== null && acceptedTypoEmail !== email.trim();

  function validate(): boolean {
    const errors: { name?: string; email?: string; password?: string } = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      errors.name = 'Name is required.';
    }
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    } else if (suggestEmailDomain(trimmedEmail) && acceptedTypoEmail !== trimmedEmail) {
      errors.email = `Did you mean ${suggestEmailDomain(trimmedEmail)}?`;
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
          {suggestionPending && domainSuggestion && (
            <div
              role="status"
              className="mt-2 rounded-[5px] border-[1.5px] border-[#0D5C63] bg-[#E7F6F7] px-3 py-2 text-sm"
            >
              <p className="font-semibold text-[#0D5C63]">Did you mean {domainSuggestion}?</p>
              <p className="mt-1 text-xs text-[#555861]">
                This only checks for common domain spelling mistakes. It does not verify that you
                own this email.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="primary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => {
                    setEmail(applyEmailDomainSuggestion(email, domainSuggestion));
                    setAcceptedTypoEmail('');
                    setFieldErrors((current) => ({ ...current, email: undefined }));
                  }}
                >
                  Use {domainSuggestion}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => setAcceptedTypoEmail(email.trim())}
                >
                  Keep this email
                </Button>
              </div>
            </div>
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
