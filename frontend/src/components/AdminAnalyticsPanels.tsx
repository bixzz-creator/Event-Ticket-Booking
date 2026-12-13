import { motion, useReducedMotion } from 'framer-motion';
import { Download, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { getErrorMessage } from '../services/api';
import {
  type AdminAnalyticsPayload,
  type AdminBookingRow,
  type AdminPaymentRow,
  type AdminPromo,
  type AdminReviewRow,
  type AdminAuditLog,
  exportAdminBookingsCsvApi,
  getAdminAnalyticsApi,
  listAdminAuditLogsApi,
  listAdminBookingsApi,
  listAdminPaymentsApi,
  listAdminPromosApi,
  listAdminReviewsApi,
  moderateAdminReviewApi,
  verifyAdminTicketApi,
} from '../services/adminAnalyticsApi';
import { formatInr } from '../utils/currency';

function BarMeter({ value, max, label }: { value: number; max: number; label: string }) {
  const width = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="truncate font-medium text-[#121316]">{label}</span>
        <span className="shrink-0 tabular-nums text-[#555861]">{value}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-[3px] border border-[#121316]/15 bg-[#EFEAE0]">
        <div
          className="h-full bg-[#0D5C63] transition-[width] duration-500"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

export function AdminAnalyticsPanel() {
  const prefersReducedMotion = useReducedMotion();
  const [data, setData] = useState<AdminAnalyticsPayload | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      setErrorMessage('');
      try {
        const payload = await getAdminAnalyticsApi();
        if (!cancelled) setData(payload);
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(getErrorMessage(error, 'Failed to load analytics.'));
          setData(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const maxPopular = Math.max(
    ...(data?.popularEvents.map((row) => row.bookingCount) ?? [0]),
    1
  );
  const maxPayment = Math.max(
    ...(data?.paymentMethodDistribution.map((row) => row.amount) ?? [0]),
    1
  );

  return (
    <section
      data-testid="admin-analytics-panel"
      aria-label="Admin analytics"
      className="space-y-5"
    >
      {errorMessage && (
        <p role="alert" className="surface-card px-4 py-3 text-sm text-[#B91C1C]">
          {errorMessage}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Users', value: data?.summary.users },
          { label: 'Events', value: data?.summary.events },
          { label: 'Confirmed', value: data?.summary.confirmedBookings },
          { label: 'Cancelled', value: data?.summary.cancelledBookings },
          {
            label: 'Revenue',
            value:
              data == null
                ? undefined
                : formatInr(data.summary.simulatedRevenue).replace(/\.00$/, ''),
          },
          {
            label: 'Refunds',
            value:
              data == null
                ? undefined
                : `${data.summary.refundCount} · ${formatInr(data.summary.refundAmount)}`,
          },
        ].map((item) => (
          <motion.div
            key={item.label}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="surface-card p-4"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#555861]">
              {item.label}
            </p>
            <p className="font-hero mt-2 text-2xl tabular-nums text-[#121316] sm:text-3xl">
              {isLoading || item.value === undefined ? '—' : item.value}
            </p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="surface-card space-y-4 p-5">
          <DisplayHeading as="h3" size="card">
            Popular Events
          </DisplayHeading>
          <div className="space-y-3">
            {(data?.popularEvents ?? []).map((row) => (
              <BarMeter
                key={row.eventId}
                label={row.eventName}
                value={row.bookingCount}
                max={maxPopular}
              />
            ))}
            {!isLoading && (data?.popularEvents.length ?? 0) === 0 && (
              <p className="text-sm text-[#555861]">No booking activity yet.</p>
            )}
          </div>
        </div>

        <div className="surface-card space-y-4 p-5">
          <DisplayHeading as="h3" size="card">
            Payment Mix
          </DisplayHeading>
          <div className="space-y-3">
            {(data?.paymentMethodDistribution ?? []).map((row) => (
              <BarMeter
                key={row.method}
                label={row.method.toUpperCase()}
                value={row.amount}
                max={maxPayment}
              />
            ))}
            {!isLoading && (data?.paymentMethodDistribution.length ?? 0) === 0 && (
              <p className="text-sm text-[#555861]">No demo payments recorded.</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="surface-card space-y-4 p-5">
          <DisplayHeading as="h3" size="card">
            Category Performance
          </DisplayHeading>
          <ul className="divide-y divide-[#121316]/10">
            {(data?.categoryPerformance ?? []).map((row) => (
              <li
                key={row.category}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <span className="font-semibold text-[#121316]">{row.category}</span>
                <span className="tabular-nums text-[#555861]">
                  {row.bookingCount} bookings · {formatInr(row.revenue)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="surface-card space-y-4 p-5">
          <DisplayHeading as="h3" size="card">
            Seat Occupancy
          </DisplayHeading>
          <ul className="space-y-3">
            {(data?.seatOccupancy ?? []).slice(0, 8).map((row) => (
              <li key={row.eventId} className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-medium">{row.eventName}</span>
                  <span className="tabular-nums text-[#0D5C63]">
                    {Math.round(row.occupancyPercent)}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-[3px] border border-[#121316]/15 bg-[#EFEAE0]">
                  <div
                    className="h-full bg-[#121316]"
                    style={{ width: `${Math.min(100, row.occupancyPercent)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function AdminOperationsPanel() {
  const [promos, setPromos] = useState<AdminPromo[]>([]);
  const [reviews, setReviews] = useState<AdminReviewRow[]>([]);
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [verifyRef, setVerifyRef] = useState('');
  const [verifyResult, setVerifyResult] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const refresh = useCallback(async () => {
    setErrorMessage('');
    try {
      const [promoRes, reviewRes, bookingRes, paymentRes, auditRes] = await Promise.all([
        listAdminPromosApi(),
        listAdminReviewsApi(),
        listAdminBookingsApi(),
        listAdminPaymentsApi(),
        listAdminAuditLogsApi(),
      ]);
      setPromos(promoRes.promos);
      setReviews(reviewRes.reviews);
      setBookings(bookingRes.bookings);
      setPayments(paymentRes.payments);
      setAuditLogs(auditRes.logs);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Failed to load operations data.'));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleApprove(reviewId: number) {
    setIsBusy(true);
    try {
      await moderateAdminReviewApi(reviewId, 'approved');
      await refresh();
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Failed to moderate review.'));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleVerify() {
    setIsBusy(true);
    setVerifyResult('');
    try {
      const result = await verifyAdminTicketApi(verifyRef.trim());
      if (result.valid || result.ticket) {
        setVerifyResult(
          `Valid · ${result.ticket?.ticketRef ?? verifyRef} · ${result.ticket?.status ?? 'valid'}`
        );
      } else {
        setVerifyResult('Invalid ticket');
      }
    } catch (error) {
      setVerifyResult(getErrorMessage(error, 'Verification failed.'));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleExport() {
    setIsBusy(true);
    try {
      const blob = await exportAdminBookingsCsvApi();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'eventhub-bookings.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'CSV export failed.'));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section
      data-testid="admin-operations-panel"
      aria-label="Admin operations"
      className="space-y-5"
    >
      {errorMessage && (
        <p role="alert" className="surface-card px-4 py-3 text-sm text-[#B91C1C]">
          {errorMessage}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="surface-card space-y-3 p-5">
          <div className="flex items-center justify-between gap-3">
            <DisplayHeading as="h3" size="card">
              Promo Codes
            </DisplayHeading>
          </div>
          <ul className="divide-y divide-[#121316]/10">
            {promos.map((promo) => (
              <li key={promo.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div>
                  <p className="font-semibold tracking-wide text-[#0D5C63]">{promo.code}</p>
                  <p className="text-[#555861]">
                    {promo.discountType === 'percent'
                      ? `${promo.discountValue}%`
                      : formatInr(promo.discountValue)}{' '}
                    · {promo.redemptionCount}
                    {promo.maxRedemptions != null ? `/${promo.maxRedemptions}` : ''} uses
                  </p>
                </div>
                <span className="text-xs font-semibold uppercase tracking-wide text-[#555861]">
                  {promo.isActive ? 'Active' : 'Off'}
                </span>
              </li>
            ))}
            {promos.length === 0 && (
              <li className="py-2 text-sm text-[#555861]">No promo codes yet.</li>
            )}
          </ul>
        </div>

        <div className="surface-card space-y-3 p-5">
          <DisplayHeading as="h3" size="card">
            Review Moderation
          </DisplayHeading>
          <ul className="space-y-3">
            {reviews.map((review) => (
              <li
                key={review.id}
                className="rounded-[5px] border border-[#121316]/12 bg-[#F7F3EC] p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">{review.eventName}</p>
                    <p className="text-xs text-[#555861]">
                      {review.userName} · {review.rating}/5 · {review.moderationStatus}
                    </p>
                    <p className="mt-1 text-sm text-[#121316]">{review.body}</p>
                  </div>
                  {review.moderationStatus !== 'approved' && (
                    <Button
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() => void handleApprove(review.id)}
                      className="shrink-0"
                    >
                      Approve
                    </Button>
                  )}
                </div>
              </li>
            ))}
            {reviews.length === 0 && (
              <li className="text-sm text-[#555861]">No reviews awaiting moderation.</li>
            )}
          </ul>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="surface-card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <DisplayHeading as="h3" size="card">
              Bookings
            </DisplayHeading>
            <Button variant="secondary" disabled={isBusy} onClick={() => void handleExport()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
          </div>
          <ul className="divide-y divide-[#121316]/10">
            {bookings.slice(0, 8).map((booking) => (
              <li key={booking.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div>
                  <p className="font-medium">{booking.eventName}</p>
                  <p className="text-[#555861]">{booking.userEmail}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-semibold">{booking.status}</p>
                  <p className="text-[#555861]">{formatInr(booking.totalPrice)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="surface-card space-y-3 p-5">
          <DisplayHeading as="h3" size="card">
            Payments
          </DisplayHeading>
          <ul className="divide-y divide-[#121316]/10">
            {payments.slice(0, 8).map((payment) => (
              <li key={payment.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div>
                  <p className="font-medium">{payment.eventName}</p>
                  <p className="text-[#555861]">
                    {payment.userEmail} · {payment.method}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-semibold">{formatInr(payment.amount)}</p>
                  <p className="text-[#555861]">{payment.status}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="surface-card space-y-3 p-5">
        <DisplayHeading as="h3" size="card">
          Ticket Verification
        </DisplayHeading>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1 text-sm font-semibold" htmlFor="admin-ticket-ref">
            Ticket ref / QR
            <input
              id="admin-ticket-ref"
              value={verifyRef}
              onChange={(event) => setVerifyRef(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-[5px] border-[1.5px] border-[#121316]/30 bg-[#F7F3EC]/70 px-3.5 text-sm outline-none focus:border-[#0D5C63] focus:ring-2 focus:ring-[#0D5C63]/15"
              placeholder="EH-XXXX"
            />
          </label>
          <Button
            variant="primary"
            disabled={isBusy || !verifyRef.trim()}
            onClick={() => void handleVerify()}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Verify Ticket
          </Button>
        </div>
        {verifyResult && (
          <p className="text-sm font-medium text-[#0D5C63]" role="status">
            {verifyResult}
          </p>
        )}
      </div>

      <div className="surface-card space-y-3 p-5" data-testid="admin-audit-log">
        <DisplayHeading as="h3" size="card">
          Audit Log
        </DisplayHeading>
        <ul className="divide-y divide-[#121316]/10">
          {auditLogs.map((log) => (
            <li key={log.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
              <div>
                <p className="font-semibold text-[#0D5C63]">{log.action}</p>
                <p className="text-[#555861]">
                  {log.entityType}
                  {log.entityId != null ? ` #${log.entityId}` : ''} · {log.adminEmail ?? 'admin'}
                </p>
              </div>
              <p className="text-xs tabular-nums text-[#555861]">{log.createdAt}</p>
            </li>
          ))}
          {auditLogs.length === 0 && (
            <li className="py-2 text-sm text-[#555861]">
              No admin audit records yet. Promo, review, seating, support, and admin refund actions are recorded here.
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
