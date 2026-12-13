import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/Button';
import { DisplayHeading } from '../components/DisplayHeading';
import { getErrorMessage } from '../services/api';
import {
  getDemoMethodsApi,
  payCheckoutApi,
  previewCheckoutApi,
} from '../services/seatingApi';
import { CheckoutPreview, DemoMethodsResponse, DemoPaymentAccount } from '../types/seating';
import { formatEventDate } from '../utils/dateFormat';
import { formatInr } from '../utils/currency';
import { launchBookingConfetti } from '../utils/celebration';
import { playPartyPopperSound } from '../utils/celebrationSound';

type PayState = 'idle' | 'processing' | 'success' | 'failed' | 'cancelled';

function createIdempotencyKey(): string {
  return `ui-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function CheckoutPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const eventId = Number(params.get('eventId'));
  const holdId = Number(params.get('holdId'));
  const initialPromo = params.get('promo') ?? '';

  const [methods, setMethods] = useState<DemoMethodsResponse | null>(null);
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [promoCode, setPromoCode] = useState(initialPromo);
  const [selectedMethod, setSelectedMethod] = useState('upi');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [payState, setPayState] = useState<PayState>('idle');
  const [transactionRef, setTransactionRef] = useState('');
  const [bookingId, setBookingId] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const idempotencyKeyRef = useRef(createIdempotencyKey());

  const accountsForMethod = useMemo(() => {
    return (methods?.accounts ?? []).filter((account) => account.method === selectedMethod);
  }, [methods, selectedMethod]);

  useEffect(() => {
    if (!Number.isInteger(eventId) || !Number.isInteger(holdId)) {
      setErrorMessage('Missing checkout details.');
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const [demo, nextPreview] = await Promise.all([
          getDemoMethodsApi(),
          previewCheckoutApi({
            eventId,
            holdId,
            promoCode: initialPromo || undefined,
          }),
        ]);
        if (cancelled) return;
        setMethods(demo);
        setPreview(nextPreview);
        setSelectedMethod(nextPreview.total === 0 ? 'free' : 'upi');
        const firstAccount = demo.accounts.find((account) =>
          nextPreview.total === 0 ? account.method === 'free' : account.method === 'upi'
        );
        setSelectedAccountId(firstAccount?.id ?? '');
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(getErrorMessage(error, 'Failed to load checkout.'));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [eventId, holdId, initialPromo]);

  useEffect(() => {
    if (!preview?.expiresAt) return;
    const tick = () => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(preview.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [preview?.expiresAt]);

  async function refreshPreview(nextPromo = promoCode) {
    const nextPreview = await previewCheckoutApi({
      eventId,
      holdId,
      promoCode: nextPromo || undefined,
    });
    setPreview(nextPreview);
    if (nextPreview.total === 0) {
      setSelectedMethod('free');
      setSelectedAccountId('free');
    }
  }

  async function handleApplyPromo() {
    setErrorMessage('');
    try {
      await refreshPreview(promoCode);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Invalid promo code.'));
    }
  }

  async function handlePay() {
    if (!selectedAccountId) {
      setErrorMessage('Select a demo payment account.');
      return;
    }
    setPayState('processing');
    setErrorMessage('');
    try {
      const result = await payCheckoutApi({
        eventId,
        holdId,
        promoCode: promoCode || undefined,
        method: selectedMethod,
        demoAccountId: selectedAccountId,
        idempotencyKey: idempotencyKeyRef.current,
      });
      setPayState('success');
      setTransactionRef(result.payment.transactionRef);
      setBookingId(result.booking.id);
      launchBookingConfetti();
      playPartyPopperSound();
    } catch (error) {
      const message = getErrorMessage(error, 'Demo payment failed.');
      if (/cancel/i.test(message) || /cancelled/i.test(String(error))) {
        setPayState('cancelled');
      } else {
        setPayState('failed');
      }
      setErrorMessage(message);
      idempotencyKeyRef.current = createIdempotencyKey();
    }
  }

  function handleRetry() {
    setPayState('idle');
    setErrorMessage('');
    idempotencyKeyRef.current = createIdempotencyKey();
  }

  function selectAccount(account: DemoPaymentAccount) {
    setSelectedAccountId(account.id);
    setSelectedMethod(account.method);
  }

  if (payState === 'success') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 text-center">
        <DisplayHeading as="h1" size="page" highlight="In!">
          You're
        </DisplayHeading>
        <p className="mt-3 text-[#555861]">Booking confirmed for your reserved seats.</p>
        <p className="mt-2 text-sm font-semibold text-[#0D5C63]">Txn {transactionRef}</p>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[#B45309]">
          Demo payment — no real money was deducted
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="primary" onClick={() => navigate('/bookings')}>
            View my bookings
          </Button>
          <Button variant="secondary" onClick={() => navigate('/events')}>
            Browse events
          </Button>
        </div>
        {bookingId ? (
          <p className="mt-4 text-sm text-[#555861]">Booking #{bookingId}</p>
        ) : null}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <DisplayHeading as="h1" size="page" highlight="Checkout">
        Demo
      </DisplayHeading>
      <p className="mt-2 text-sm font-semibold text-[#B45309]">
        {methods?.notice ??
          'EventHub demo checkout — no real money is deducted and no real financial credentials are collected.'}
      </p>

      {secondsLeft != null && (
        <p className="mt-3 text-sm font-semibold text-[#0D5C63]" aria-live="polite">
          Hold expires in {Math.floor(secondsLeft / 60)}:
          {String(secondsLeft % 60).padStart(2, '0')}
        </p>
      )}

      {!preview ? (
        <div className="mt-8 space-y-3">
          <div className="h-24 animate-pulse rounded-[5px] bg-[#EFEAE0]" />
          <div className="h-40 animate-pulse rounded-[5px] bg-[#EFEAE0]" />
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <section className="space-y-4">
            <div className="surface-card p-5 shadow-[4px_4px_0_#121316]">
              <h2 className="font-hero text-2xl uppercase">{preview.eventName}</h2>
              <p className="mt-1 text-sm text-[#555861]">
                {preview.venue} · {formatEventDate(preview.eventDateTime)}
              </p>
              <ul className="mt-4 space-y-2">
                {(preview.seats ?? []).map((seat) => (
                  <li
                    key={seat.seatId}
                    className="flex items-center justify-between border-b border-[#121316]/10 py-2 text-sm"
                  >
                    <span>
                      {seat.label} · {seat.categoryName}
                    </span>
                    <span className="font-semibold">{formatInr(seat.unitPrice)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 space-y-1 text-sm">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatInr(preview.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#0D5C63]">
                  <span>Discount</span>
                  <span>-{formatInr(preview.discountAmount)}</span>
                </div>
                <div className="flex justify-between font-hero text-2xl uppercase">
                  <span>Total</span>
                  <span>{formatInr(preview.total)}</span>
                </div>
              </div>
            </div>

            <div className="surface-card p-5">
              <label htmlFor="promo-code" className="text-sm font-semibold">
                Promo code
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="promo-code"
                  value={promoCode}
                  onChange={(event) => setPromoCode(event.target.value.toUpperCase())}
                  className="input-eh flex-1"
                  placeholder="EVENTHUB10"
                />
                <Button variant="secondary" onClick={() => void handleApplyPromo()}>
                  Apply
                </Button>
              </div>
            </div>
          </section>

          <section className="surface-card space-y-4 p-5 shadow-[4px_4px_0_#121316]">
            <h2 className="font-hero text-xl uppercase">Demo payment</h2>
            <div className="flex flex-wrap gap-2">
              {(methods?.methods ?? [])
                .filter((method) => (preview.total === 0 ? method.id === 'free' : method.id !== 'free'))
                .map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    className={`btn-eh btn-eh-sm ${
                      selectedMethod === method.id ? 'btn-eh-primary' : 'btn-eh-paper'
                    }`}
                    onClick={() => {
                      setSelectedMethod(method.id);
                      const account = methods?.accounts.find((entry) => entry.method === method.id);
                      setSelectedAccountId(account?.id ?? '');
                    }}
                  >
                    {method.label}
                  </button>
                ))}
            </div>

            <div className="space-y-2">
              {accountsForMethod.map((account) => (
                <button
                  key={account.id}
                  type="button"
                  onClick={() => selectAccount(account)}
                  className={`flex w-full flex-col rounded-[5px] border-[1.5px] px-3 py-2 text-left text-sm transition ${
                    selectedAccountId === account.id
                      ? 'border-[#0D5C63] bg-[#E7F6F7]'
                      : 'border-[#121316] bg-[#FFFCF7]'
                  }`}
                >
                  <span className="font-semibold">{account.label}</span>
                  <span className="text-xs text-[#555861]">{account.hint}</span>
                </button>
              ))}
            </div>

            {payState === 'processing' ? (
              <div className="rounded-[5px] border-[1.5px] border-[#121316] bg-[#121316] p-4 text-[#FFFCF7]">
                <p className="font-hero text-lg uppercase tracking-wide">Processing demo payment…</p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#333]">
                  <div className="h-full w-2/3 animate-pulse bg-[#68C6CE]" />
                </div>
              </div>
            ) : null}

            {(payState === 'failed' || payState === 'cancelled') && (
              <div className="rounded-[5px] border-[1.5px] border-[#B91C1C] bg-[#FEF2F2] p-3 text-sm">
                <p className="font-semibold text-[#B91C1C]">
                  {payState === 'cancelled' ? 'Payment cancelled' : 'Payment failed'}
                </p>
                <p className="mt-1 text-[#555861]">{errorMessage}</p>
                <Button variant="secondary" className="mt-3" onClick={handleRetry}>
                  Retry demo payment
                </Button>
              </div>
            )}

            {errorMessage && payState === 'idle' ? (
              <p className="text-sm font-semibold text-[#B91C1C]" role="alert">
                {errorMessage}
              </p>
            ) : null}

            <Button
              variant="primary"
              className="w-full"
              disabled={payState === 'processing' || !selectedAccountId}
              onClick={() => void handlePay()}
            >
              {preview.total === 0
                ? 'Confirm free booking'
                : `Pay ${formatInr(preview.total)} (demo)`}
            </Button>
            <p className="text-xs text-[#555861]">
              Uses predefined dummy accounts only. Never enter real card, UPI or banking credentials.
            </p>
            <Link to={`/events/${eventId}/select-seats`} className="text-sm font-semibold text-[#0D5C63]">
              Change seats
            </Link>
          </section>
        </div>
      )}
    </main>
  );
}
