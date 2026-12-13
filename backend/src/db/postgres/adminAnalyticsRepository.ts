import type { Pool } from 'pg';
import type {
  AdminAnalyticsPayload,
  AdminBookingRow,
  AdminPaymentRow,
  AdminPromoRow,
  AdminReviewRow,
  CategoryPerformanceRow,
  PaymentMethodRow,
  PopularEventRow,
  SeatOccupancyRow,
} from '../adminAnalyticsRepository';
import { toMoneyNumber } from './money';
import { toIsoString } from './time';

export async function getAdminAnalytics(db: Pool): Promise<AdminAnalyticsPayload> {
  const [
    users,
    events,
    confirmed,
    cancelled,
    revenue,
    refundCount,
    refundAmount,
    popular,
    categories,
    occupancy,
    payments,
  ] = await Promise.all([
    db.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM users`),
    db.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM events`),
    db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM bookings WHERE status = 'confirmed'`
    ),
    db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM bookings WHERE status = 'cancelled'`
    ),
    db.query<{ total: string | null }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS total FROM demo_payments WHERE status = 'succeeded'`
    ),
    db.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM refunds`),
    db.query<{ total: string | null }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS total FROM refunds`
    ),
    db.query<{
      event_id: number;
      event_name: string;
      booking_count: string;
      revenue: string;
    }>(
      `SELECT e.id AS event_id, e.name AS event_name,
              COUNT(b.id)::text AS booking_count,
              COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN b.total_price ELSE 0 END), 0)::text AS revenue
       FROM events e
       LEFT JOIN bookings b ON b.event_id = e.id
       GROUP BY e.id
       ORDER BY COUNT(b.id) DESC, COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN b.total_price ELSE 0 END), 0) DESC, e.id ASC
       LIMIT 10`
    ),
    db.query<{
      category: string;
      event_count: string;
      booking_count: string;
      revenue: string;
    }>(
      `SELECT e.category AS category,
              COUNT(DISTINCT e.id)::text AS event_count,
              COUNT(b.id)::text AS booking_count,
              COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN b.total_price ELSE 0 END), 0)::text AS revenue
       FROM events e
       LEFT JOIN bookings b ON b.event_id = e.id
       GROUP BY e.category
       ORDER BY COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN b.total_price ELSE 0 END), 0) DESC,
                COUNT(b.id) DESC, e.category ASC`
    ),
    db.query<{
      event_id: number;
      event_name: string;
      capacity: string;
      booked_seats: string;
    }>(
      `SELECT e.id AS event_id,
              e.name AS event_name,
              CASE
                WHEN EXISTS (SELECT 1 FROM seats s WHERE s.event_id = e.id)
                  THEN (SELECT COUNT(*) FROM seats s WHERE s.event_id = e.id)
                ELSE e.available_seats + COALESCE((
                  SELECT SUM(b.ticket_count) FROM bookings b
                  WHERE b.event_id = e.id AND b.status = 'confirmed'
                ), 0)
              END::text AS capacity,
              CASE
                WHEN EXISTS (SELECT 1 FROM seats s WHERE s.event_id = e.id)
                  THEN (SELECT COUNT(*) FROM seats s WHERE s.event_id = e.id AND s.status = 'booked')
                ELSE COALESCE((
                  SELECT SUM(b.ticket_count) FROM bookings b
                  WHERE b.event_id = e.id AND b.status = 'confirmed'
                ), 0)
              END::text AS booked_seats
       FROM events e
       ORDER BY e.event_date_time ASC`
    ),
    db.query<{ method: string; count: string; amount: string }>(
      `SELECT method,
              COUNT(*)::text AS count,
              COALESCE(SUM(amount), 0)::text AS amount
       FROM demo_payments
       WHERE status = 'succeeded'
       GROUP BY method
       ORDER BY COALESCE(SUM(amount), 0) DESC, COUNT(*) DESC`
    ),
  ]);

  const popularEvents: PopularEventRow[] = popular.rows.map((row) => ({
    eventId: row.event_id,
    eventName: row.event_name,
    bookingCount: Number(row.booking_count),
    revenue: toMoneyNumber(row.revenue),
  }));

  const categoryPerformance: CategoryPerformanceRow[] = categories.rows.map((row) => ({
    category: row.category,
    eventCount: Number(row.event_count),
    bookingCount: Number(row.booking_count),
    revenue: toMoneyNumber(row.revenue),
  }));

  const seatOccupancy: SeatOccupancyRow[] = occupancy.rows.map((row) => {
    const capacity = Number(row.capacity);
    const bookedSeats = Number(row.booked_seats);
    return {
      eventId: row.event_id,
      eventName: row.event_name,
      capacity,
      bookedSeats,
      occupancyPercent: capacity > 0 ? Number(((bookedSeats / capacity) * 100).toFixed(2)) : 0,
    };
  });

  const paymentMethodDistribution: PaymentMethodRow[] = payments.rows.map((row) => ({
    method: row.method,
    count: Number(row.count),
    amount: toMoneyNumber(row.amount),
  }));

  return {
    summary: {
      users: Number(users.rows[0].count),
      events: Number(events.rows[0].count),
      confirmedBookings: Number(confirmed.rows[0].count),
      cancelledBookings: Number(cancelled.rows[0].count),
      simulatedRevenue: toMoneyNumber(revenue.rows[0].total ?? 0),
      refundCount: Number(refundCount.rows[0].count),
      refundAmount: toMoneyNumber(refundAmount.rows[0].total ?? 0),
    },
    popularEvents,
    categoryPerformance,
    seatOccupancy,
    paymentMethodDistribution,
  };
}

export async function listAdminBookings(db: Pool): Promise<AdminBookingRow[]> {
  const result = await db.query<{
    id: number;
    user_id: number;
    user_email: string;
    event_id: number;
    event_name: string;
    ticket_count: number;
    total_price: string;
    status: string;
    booking_date: string;
    payment_status: string | null;
  }>(
    `SELECT b.id, b.user_id, u.email AS user_email, b.event_id, e.name AS event_name,
            b.ticket_count, b.total_price::text, b.status, b.booking_date, b.payment_status
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN events e ON e.id = b.event_id
     ORDER BY b.id DESC`
  );

  return result.rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    eventId: row.event_id,
    eventName: row.event_name,
    ticketCount: row.ticket_count,
    totalPrice: toMoneyNumber(row.total_price),
    status: row.status,
    bookingDate: row.booking_date,
    paymentStatus: row.payment_status,
  }));
}

export async function listAdminPayments(db: Pool): Promise<AdminPaymentRow[]> {
  const result = await db.query<{
    id: number;
    booking_id: number | null;
    user_id: number;
    user_email: string;
    event_id: number;
    event_name: string;
    amount: string;
    method: string;
    status: string;
    transaction_ref: string;
    created_at: Date | string;
  }>(
    `SELECT p.id, p.booking_id, p.user_id, u.email AS user_email, p.event_id,
            e.name AS event_name, p.amount::text, p.method, p.status,
            p.transaction_ref, p.created_at
     FROM demo_payments p
     JOIN users u ON u.id = p.user_id
     JOIN events e ON e.id = p.event_id
     ORDER BY p.id DESC`
  );

  return result.rows.map((row) => ({
    id: row.id,
    bookingId: row.booking_id,
    userId: row.user_id,
    userEmail: row.user_email,
    eventId: row.event_id,
    eventName: row.event_name,
    amount: toMoneyNumber(row.amount),
    method: row.method,
    status: row.status,
    transactionRef: row.transaction_ref,
    createdAt: toIsoString(row.created_at),
  }));
}

export async function listAdminReviews(db: Pool, status?: string): Promise<AdminReviewRow[]> {
  const result = status
    ? await db.query<{
        id: number;
        user_id: number;
        user_name: string;
        event_id: number;
        event_name: string;
        rating: number;
        body: string;
        moderation_status: string;
        created_at: Date | string;
      }>(
        `SELECT r.id, r.user_id, u.name AS user_name, r.event_id, e.name AS event_name,
                r.rating, r.body, r.moderation_status, r.created_at
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         JOIN events e ON e.id = r.event_id
         WHERE r.moderation_status = $1
         ORDER BY r.id DESC`,
        [status]
      )
    : await db.query<{
        id: number;
        user_id: number;
        user_name: string;
        event_id: number;
        event_name: string;
        rating: number;
        body: string;
        moderation_status: string;
        created_at: Date | string;
      }>(
        `SELECT r.id, r.user_id, u.name AS user_name, r.event_id, e.name AS event_name,
                r.rating, r.body, r.moderation_status, r.created_at
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         JOIN events e ON e.id = r.event_id
         ORDER BY r.id DESC`
      );

  return result.rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    eventId: row.event_id,
    eventName: row.event_name,
    rating: row.rating,
    body: row.body,
    moderationStatus: row.moderation_status,
    createdAt: toIsoString(row.created_at),
  }));
}

function mapPromo(row: {
  id: number;
  code: string;
  description: string | null;
  discount_type: 'percent' | 'flat';
  discount_value: string;
  event_id: number | null;
  max_redemptions: number | null;
  redemption_count: number;
  is_active: boolean;
  expires_at: Date | string | null;
}): AdminPromoRow {
  return {
    id: row.id,
    code: row.code,
    description: row.description,
    discountType: row.discount_type,
    discountValue: toMoneyNumber(row.discount_value),
    eventId: row.event_id,
    maxRedemptions: row.max_redemptions,
    redemptionCount: row.redemption_count,
    isActive: Boolean(row.is_active),
    expiresAt: row.expires_at ? toIsoString(row.expires_at) : null,
  };
}

export async function listPromos(db: Pool): Promise<AdminPromoRow[]> {
  const result = await db.query<{
    id: number;
    code: string;
    description: string | null;
    discount_type: 'percent' | 'flat';
    discount_value: string;
    event_id: number | null;
    max_redemptions: number | null;
    redemption_count: number;
    is_active: boolean;
    expires_at: Date | string | null;
  }>(
    `SELECT id, code, description, discount_type, discount_value::text, event_id,
            max_redemptions, redemption_count, is_active, expires_at
     FROM promo_codes
     ORDER BY id DESC`
  );
  return result.rows.map(mapPromo);
}

export async function createPromo(
  db: Pool,
  input: {
    code: string;
    description?: string | null;
    discountType: 'percent' | 'flat';
    discountValue: number;
    eventId?: number | null;
    maxRedemptions?: number | null;
    isActive?: boolean;
    expiresAt?: string | null;
  }
): Promise<AdminPromoRow> {
  const result = await db.query<{
    id: number;
    code: string;
    description: string | null;
    discount_type: 'percent' | 'flat';
    discount_value: string;
    event_id: number | null;
    max_redemptions: number | null;
    redemption_count: number;
    is_active: boolean;
    expires_at: Date | string | null;
  }>(
    `INSERT INTO promo_codes (
       code, description, discount_type, discount_value, event_id,
       max_redemptions, redemption_count, is_active, expires_at
     ) VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $8)
     RETURNING id, code, description, discount_type, discount_value::text, event_id,
               max_redemptions, redemption_count, is_active, expires_at`,
    [
      input.code.trim().toUpperCase(),
      input.description ?? null,
      input.discountType,
      input.discountValue,
      input.eventId ?? null,
      input.maxRedemptions ?? null,
      input.isActive !== false,
      input.expiresAt ?? null,
    ]
  );
  return mapPromo(result.rows[0]);
}

export async function updatePromo(
  db: Pool,
  promoId: number,
  input: {
    description?: string | null;
    discountValue?: number;
    maxRedemptions?: number | null;
    isActive?: boolean;
    expiresAt?: string | null;
    eventId?: number | null;
  }
): Promise<AdminPromoRow | null> {
  const existing = await db.query<{
    id: number;
    description: string | null;
    discount_value: string;
    event_id: number | null;
    max_redemptions: number | null;
    is_active: boolean;
    expires_at: Date | string | null;
  }>(`SELECT id, description, discount_value::text, event_id, max_redemptions, is_active, expires_at
      FROM promo_codes WHERE id = $1`, [promoId]);
  if (!existing.rows[0]) return null;

  const current = existing.rows[0];
  const result = await db.query<{
    id: number;
    code: string;
    description: string | null;
    discount_type: 'percent' | 'flat';
    discount_value: string;
    event_id: number | null;
    max_redemptions: number | null;
    redemption_count: number;
    is_active: boolean;
    expires_at: Date | string | null;
  }>(
    `UPDATE promo_codes
     SET description = $1,
         discount_value = $2,
         max_redemptions = $3,
         is_active = $4,
         expires_at = $5,
         event_id = $6
     WHERE id = $7
     RETURNING id, code, description, discount_type, discount_value::text, event_id,
               max_redemptions, redemption_count, is_active, expires_at`,
    [
      input.description !== undefined ? input.description : current.description,
      input.discountValue !== undefined ? input.discountValue : toMoneyNumber(current.discount_value),
      input.maxRedemptions !== undefined ? input.maxRedemptions : current.max_redemptions,
      input.isActive !== undefined ? input.isActive : current.is_active,
      input.expiresAt !== undefined
        ? input.expiresAt
        : current.expires_at
          ? toIsoString(current.expires_at)
          : null,
      input.eventId !== undefined ? input.eventId : current.event_id,
      promoId,
    ]
  );
  return mapPromo(result.rows[0]);
}

export async function deletePromo(db: Pool, promoId: number): Promise<boolean> {
  const result = await db.query(`DELETE FROM promo_codes WHERE id = $1`, [promoId]);
  return (result.rowCount ?? 0) > 0;
}

export async function buildBookingsCsv(db: Pool): Promise<string> {
  const bookings = await listAdminBookings(db);
  const header = 'id,userEmail,eventName,status,totalPrice,ticketCount,bookingDate';
  const lines = bookings.map((booking) =>
    [
      booking.id,
      csvEscape(booking.userEmail),
      csvEscape(booking.eventName),
      booking.status,
      booking.totalPrice,
      booking.ticketCount,
      csvEscape(booking.bookingDate),
    ].join(',')
  );
  return [header, ...lines].join('\n');
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
