import { FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Heart, History, KeyRound, Ticket, Wallet } from 'lucide-react';
import { Button } from '../components/Button';
import { DisplayHeading } from '../components/DisplayHeading';
import { useAuth } from '../context/AuthContext';
import {
  changeMyPasswordApi,
  loadAccountSnapshot,
  updateMyProfileApi,
} from '../services/accountApi';
import { getErrorMessage } from '../services/api';
import { DemoPayment, UserProfile } from '../types/account';
import { BookingWithEvent } from '../types/booking';
import { DiscoveryEvent } from '../types/discovery';
import { formatInr } from '../utils/currency';
import { formatEventDate } from '../utils/dateFormat';

const CATEGORY_OPTIONS = ['Music', 'Technology', 'Sports', 'Comedy', 'Theatre', 'Arts'];

export function AccountPage() {
  const prefersReducedMotion = useReducedMotion();
  const { updateUser } = useAuth();
  const requestIdRef = useRef(0);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [wishlist, setWishlist] = useState<DiscoveryEvent[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<DiscoveryEvent[]>([]);
  const [bookings, setBookings] = useState<BookingWithEvent[]>([]);
  const [payments, setPayments] = useState<DemoPayment[]>([]);
  const [paymentsNotice, setPaymentsNotice] = useState('');

  const [name, setName] = useState('');
  const [preferredCity, setPreferredCity] = useState('');
  const [favoriteCategories, setFavoriteCategories] = useState<string[]>([]);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const loadAccount = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setLoadError('');
    try {
      const snapshot = await loadAccountSnapshot();
      if (requestId !== requestIdRef.current) return;
      setProfile(snapshot.profile);
      setName(snapshot.profile.name);
      setPreferredCity(snapshot.profile.preferredCity ?? '');
      setFavoriteCategories(snapshot.profile.favoriteCategories);
      setWishlist(snapshot.wishlist);
      setRecentlyViewed(snapshot.recentlyViewed);
      setBookings(snapshot.bookings);
      setPayments(snapshot.payments.payments);
      setPaymentsNotice(snapshot.payments.notice);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setLoadError(getErrorMessage(error, 'Failed to load your account.'));
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadAccount();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadAccount]);

  function toggleCategory(category: string) {
    setFavoriteCategories((prev) =>
      prev.includes(category) ? prev.filter((item) => item !== category) : [...prev, category]
    );
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError('');
    setProfileMessage('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setProfileError('Name is required.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const response = await updateMyProfileApi({
        name: trimmedName,
        preferredCity: preferredCity.trim() || null,
        favoriteCategories,
      });
      setProfile(response.profile);
      setName(response.profile.name);
      setPreferredCity(response.profile.preferredCity ?? '');
      setFavoriteCategories(response.profile.favoriteCategories);
      updateUser({
        id: response.profile.id,
        name: response.profile.name,
        email: response.profile.email,
        role: response.profile.role,
      });
      setProfileMessage('Profile saved.');
    } catch (error) {
      setProfileError(getErrorMessage(error, 'Unable to save profile.'));
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleUpdatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError('');
    setPasswordMessage('');

    if (!currentPassword) {
      setPasswordError('Current password is required.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }

    setIsSavingPassword(true);
    try {
      const response = await changeMyPasswordApi({
        currentPassword,
        newPassword,
      });
      setPasswordMessage(response.message || 'Password updated.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (error) {
      setPasswordError(getErrorMessage(error, 'Unable to update password.'));
    } finally {
      setIsSavingPassword(false);
    }
  }

  return (
    <main data-testid="account-page" className="min-h-[60vh] bg-[#F7F3EC] text-[#121316]">
      <div className="mx-auto max-w-6xl space-y-8 px-3 py-8 sm:px-6 sm:py-12 lg:px-8">
        <motion.header
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="space-y-2"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D5C63]">
            Member Hub
          </p>
          <DisplayHeading as="h1" size="page" highlight="Account">
            Your
          </DisplayHeading>
          <p className="max-w-2xl text-sm text-[#555861]">
            Manage preferences, review wishlist activity, and keep booking and demo payment history
            in one place.
          </p>
        </motion.header>

        {isLoading ? (
          <p className="text-sm text-[#555861]">Loading your account…</p>
        ) : loadError ? (
          <div
            role="alert"
            className="flex flex-col gap-3 border-[1.5px] border-[#121316]/20 bg-[#FFFCF7] p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 text-[#B91C1C]" aria-hidden="true" />
              <div>
                <p className="font-semibold">Unable to load account</p>
                <p className="mt-1 text-sm text-[#555861]">{loadError}</p>
              </div>
            </div>
            <Button variant="primary" onClick={() => void loadAccount()}>
              Try Again
            </Button>
          </div>
        ) : (
          <>
            <section
              aria-labelledby="profile-heading"
              className="border-[1.5px] border-[#121316]/15 bg-[#FFFCF7] p-5 sm:p-7"
            >
              <div className="mb-5 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
                <DisplayHeading as="h2" id="profile-heading" size="section">
                  Profile
                </DisplayHeading>
              </div>
              <form className="space-y-4" onSubmit={(event) => void handleSaveProfile(event)}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-semibold">Name</span>
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      className="w-full rounded-[5px] border-[1.5px] border-[#121316]/25 bg-[#F7F3EC] px-3 py-2.5 text-[#121316] outline-none focus:border-[#0D5C63]"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-semibold">Email</span>
                    <input
                      value={profile?.email ?? ''}
                      disabled
                      className="w-full rounded-[5px] border-[1.5px] border-[#121316]/15 bg-[#EFEAE0] px-3 py-2.5 text-[#555861]"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-semibold">Preferred city</span>
                    <input
                      value={preferredCity}
                      onChange={(event) => setPreferredCity(event.target.value)}
                      className="w-full rounded-[5px] border-[1.5px] border-[#121316]/25 bg-[#F7F3EC] px-3 py-2.5 text-[#121316] outline-none focus:border-[#0D5C63]"
                    />
                  </label>
                </div>

                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">Favorite categories</legend>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORY_OPTIONS.map((category) => {
                      const selected = favoriteCategories.includes(category);
                      return (
                        <button
                          key={category}
                          type="button"
                          onClick={() => toggleCategory(category)}
                          className={`rounded-[5px] border-[1.5px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                            selected
                              ? 'border-[#121316] bg-[#0D5C63] text-[#FFFCF7]'
                              : 'border-[#121316]/25 bg-[#F7F3EC] text-[#121316] hover:bg-[#EFEAE0]'
                          }`}
                        >
                          {category}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {profileError && (
                  <p role="alert" className="text-sm font-medium text-[#B91C1C]">
                    {profileError}
                  </p>
                )}
                {profileMessage && (
                  <p role="status" className="text-sm font-medium text-[#0D5C63]">
                    {profileMessage}
                  </p>
                )}

                <Button type="submit" variant="primary" disabled={isSavingProfile}>
                  {isSavingProfile ? 'Saving…' : 'Save profile'}
                </Button>
              </form>
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <AccountListSection
                title="Wishlist"
                icon={<Heart className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />}
                empty="No wishlist events yet."
                items={wishlist.map((event) => ({
                  key: `wish-${event.id}`,
                  title: event.name,
                  meta: `${event.city ?? event.venue} · ${formatEventDate(event.eventDateTime)}`,
                  to: `/events/${event.id}`,
                }))}
              />
              <AccountListSection
                title="Recently viewed"
                icon={<History className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />}
                empty="No recently viewed events."
                items={recentlyViewed.map((event) => ({
                  key: `view-${event.id}`,
                  title: event.name,
                  meta: `${event.city ?? event.venue} · ${formatEventDate(event.eventDateTime)}`,
                  to: `/events/${event.id}`,
                }))}
              />
            </div>

            <section
              aria-labelledby="booking-history-heading"
              className="border-[1.5px] border-[#121316]/15 bg-[#FFFCF7] p-5 sm:p-7"
            >
              <div className="mb-4 flex items-center gap-2">
                <Ticket className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
                <DisplayHeading as="h2" id="booking-history-heading" size="section">
                  Booking history
                </DisplayHeading>
              </div>
              {bookings.length === 0 ? (
                <p className="text-sm text-[#555861]">No bookings yet.</p>
              ) : (
                <ul className="space-y-3">
                  {bookings.map((booking) => (
                    <li
                      key={booking.id}
                      className="flex flex-col gap-1 border-b border-[#121316]/10 pb-3 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-semibold">{booking.eventName}</p>
                        <p className="text-sm text-[#555861]">
                          EH-{booking.id} · {booking.status} · {booking.ticketCount} ticket
                          {booking.ticketCount === 1 ? '' : 's'}
                        </p>
                      </div>
                      <p className="text-sm font-semibold tabular-nums">
                        {formatInr(booking.totalPrice)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/bookings" className="mt-4 inline-flex text-sm font-semibold text-[#0D5C63]">
                Open full bookings
              </Link>
            </section>

            <section
              aria-labelledby="payment-history-heading"
              className="border-[1.5px] border-[#121316]/15 bg-[#FFFCF7] p-5 sm:p-7"
            >
              <div className="mb-4 flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
                <DisplayHeading as="h2" id="payment-history-heading" size="section">
                  Payment history
                </DisplayHeading>
              </div>
              {paymentsNotice && (
                <p className="mb-3 text-xs font-medium uppercase tracking-[0.08em] text-[#0D5C63]">
                  {paymentsNotice}
                </p>
              )}
              {payments.length === 0 ? (
                <p className="text-sm text-[#555861]">No demo payments recorded.</p>
              ) : (
                <ul className="space-y-3">
                  {payments.map((payment) => (
                    <li
                      key={payment.id}
                      className="flex flex-col gap-1 border-b border-[#121316]/10 pb-3 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-semibold uppercase tracking-wide">
                          {payment.transactionRef}
                        </p>
                        <p className="text-sm text-[#555861]">
                          {payment.method} · {payment.status}
                        </p>
                      </div>
                      <p className="text-sm font-semibold tabular-nums">
                        {formatInr(payment.amount)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="password-heading"
              className="border-[1.5px] border-[#121316]/15 bg-[#FFFCF7] p-5 sm:p-7"
            >
              <DisplayHeading as="h2" id="password-heading" size="section" className="mb-4">
                Password
              </DisplayHeading>
              <form className="max-w-md space-y-4" onSubmit={(event) => void handleUpdatePassword(event)}>
                <label className="block space-y-1.5 text-sm">
                  <span className="font-semibold">Current password</span>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    className="w-full rounded-[5px] border-[1.5px] border-[#121316]/25 bg-[#F7F3EC] px-3 py-2.5 outline-none focus:border-[#0D5C63]"
                  />
                </label>
                <label className="block space-y-1.5 text-sm">
                  <span className="font-semibold">New password</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    className="w-full rounded-[5px] border-[1.5px] border-[#121316]/25 bg-[#F7F3EC] px-3 py-2.5 outline-none focus:border-[#0D5C63]"
                  />
                </label>
                {passwordError && (
                  <p role="alert" className="text-sm font-medium text-[#B91C1C]">
                    {passwordError}
                  </p>
                )}
                {passwordMessage && (
                  <p role="status" className="text-sm font-medium text-[#0D5C63]">
                    {passwordMessage}
                  </p>
                )}
                <Button type="submit" variant="primary" disabled={isSavingPassword}>
                  {isSavingPassword ? 'Updating…' : 'Update password'}
                </Button>
              </form>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function AccountListSection({
  title,
  icon,
  empty,
  items,
}: {
  title: string;
  icon: ReactNode;
  empty: string;
  items: Array<{ key: string; title: string; meta: string; to: string }>;
}) {
  return (
    <section className="border-[1.5px] border-[#121316]/15 bg-[#FFFCF7] p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-2">
        {icon}
        <h2 className="heading-section text-2xl text-[#121316]">{title}</h2>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-[#555861]">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.key}>
              <Link to={item.to} className="group block">
                <p className="font-semibold group-hover:text-[#0D5C63]">{item.title}</p>
                <p className="text-sm text-[#555861]">{item.meta}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
