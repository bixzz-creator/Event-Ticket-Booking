import { getDatabase } from './database';

export interface AdminAnalyticsSummary {
  users: number;
  events: number;
  confirmedBookings: number;
  cancelledBookings: number;
  simulatedRevenue: number;
  refundCount: number;
  refundAmount: number;
}

export interface PopularEventRow {
  eventId: number;
  eventName: string;
  bookingCount: number;
  revenue: number;
}

export interface CategoryPerformanceRow {
  category: string;
  eventCount: number;
  bookingCount: number;
  revenue: number;
}

export interface SeatOccupancyRow {
  eventId: number;
  eventName: string;
  capacity: number;
  bookedSeats: number;
  occupancyPercent: number;
}

export interface PaymentMethodRow {
  method: string;
  count: number;
  amount: number;
}

export interface AdminAnalyticsPayload {
  summary: AdminAnalyticsSummary;
  popularEvents: PopularEventRow[];
  categoryPerformance: CategoryPerformanceRow[];
  seatOccupancy: SeatOccupancyRow[];
  paymentMethodDistribution: PaymentMethodRow[];
}

export interface AdminBookingRow {
  id: number;
  userId: number;
  userEmail: string;
  eventId: number;
  eventName: string;
  ticketCount: number;
  totalPrice: number;
  status: string;
  bookingDate: string;
  paymentStatus: string | null;
}

export interface AdminPaymentRow {
  id: number;
  bookingId: number | null;
  userId: number;
  userEmail: string;
  eventId: number;
  eventName: string;
  amount: number;
  method: string;
  status: string;
  transactionRef: string;
  createdAt: string;
}

export interface AdminReviewRow {
  id: number;
  userId: number;
  userName: string;
  eventId: number;
  eventName: string;
  rating: number;
  body: string;
  moderationStatus: string;
  createdAt: string;
}

export interface AdminPromoRow {
  id: number;
  code: string;
  description: string | null;
  discountType: 'percent' | 'flat';
  discountValue: number;
  eventId: number | null;
  maxRedemptions: number | null;
  redemptionCount: number;
  isActive: boolean;
  expiresAt: string | null;
}

function countScalar(sql: string): number {
  const row = getDatabase().prepare(sql).get() as { count: number };
  return Number(row.count);
}

function sumScalar(sql: string): number {
  const row = getDatabase().prepare(sql).get() as { total: number | null };
  return Number(row.total ?? 0);
}

export function getAdminAnalytics(): AdminAnalyticsPayload {
  const db = getDatabase();

  const summary: AdminAnalyticsSummary = {
    users: countScalar(`SELECT COUNT(*) AS count FROM users`),
    events: countScalar(`SELECT COUNT(*) AS count FROM events`),
    confirmedBookings: countScalar(
      `SELECT COUNT(*) AS count FROM bookings WHERE status = 'confirmed'`
    ),
    cancelledBookings: countScalar(
      `SELECT COUNT(*) AS count FROM bookings WHERE status = 'cancelled'`
    ),
    simulatedRevenue: sumScalar(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM demo_payments WHERE status = 'succeeded'`
    ),
    refundCount: countScalar(`SELECT COUNT(*) AS count FROM refunds`),
    refundAmount: sumScalar(`SELECT COALESCE(SUM(amount), 0) AS total FROM refunds`),
  };

  const popularEvents = db
    .prepare(
      `SELECT e.id AS eventId, e.name AS eventName,
              COUNT(b.id) AS bookingCount,
              COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN b.total_price ELSE 0 END), 0) AS revenue
       FROM events e
       LEFT JOIN bookings b ON b.event_id = e.id
       GROUP BY e.id
       ORDER BY bookingCount DESC, revenue DESC, e.id ASC
       LIMIT 10`
    )
    .all() as Array<{
    eventId: number;
    eventName: string;
    bookingCount: number;
    revenue: number;
  }>;

  const categoryPerformance = db
    .prepare(
      `SELECT e.category AS category,
              COUNT(DISTINCT e.id) AS eventCount,
              COUNT(b.id) AS bookingCount,
              COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN b.total_price ELSE 0 END), 0) AS revenue
       FROM events e
       LEFT JOIN bookings b ON b.event_id = e.id
       GROUP BY e.category
       ORDER BY revenue DESC, bookingCount DESC, e.category ASC`
    )
    .all() as CategoryPerformanceRow[];

  const seatOccupancyRaw = db
    .prepare(
      `SELECT e.id AS eventId,
              e.name AS eventName,
              CASE
                WHEN EXISTS (SELECT 1 FROM seats s WHERE s.event_id = e.id)
                  THEN (SELECT COUNT(*) FROM seats s WHERE s.event_id = e.id)
                ELSE e.available_seats + COALESCE((
                  SELECT SUM(b.ticket_count) FROM bookings b
                  WHERE b.event_id = e.id AND b.status = 'confirmed'
                ), 0)
              END AS capacity,
              CASE
                WHEN EXISTS (SELECT 1 FROM seats s WHERE s.event_id = e.id)
                  THEN (SELECT COUNT(*) FROM seats s WHERE s.event_id = e.id AND s.status = 'booked')
                ELSE COALESCE((
                  SELECT SUM(b.ticket_count) FROM bookings b
                  WHERE b.event_id = e.id AND b.status = 'confirmed'
                ), 0)
              END AS bookedSeats
       FROM events e
       ORDER BY e.event_date_time ASC`
    )
    .all() as Array<{
    eventId: number;
    eventName: string;
    capacity: number;
    bookedSeats: number;
  }>;

  const seatOccupancy: SeatOccupancyRow[] = seatOccupancyRaw.map((row) => {
    const capacity = Number(row.capacity);
    const bookedSeats = Number(row.bookedSeats);
    const occupancyPercent =
      capacity > 0 ? Number(((bookedSeats / capacity) * 100).toFixed(2)) : 0;
    return {
      eventId: row.eventId,
      eventName: row.eventName,
      capacity,
      bookedSeats,
      occupancyPercent,
    };
  });

  const paymentMethodDistribution = db
    .prepare(
      `SELECT method,
              COUNT(*) AS count,
              COALESCE(SUM(amount), 0) AS amount
       FROM demo_payments
       WHERE status = 'succeeded'
       GROUP BY method
       ORDER BY amount DESC, count DESC`
    )
    .all() as PaymentMethodRow[];

  return {
    summary,
    popularEvents: popularEvents.map((row) => ({
      eventId: row.eventId,
      eventName: row.eventName,
      bookingCount: Number(row.bookingCount),
      revenue: Number(row.revenue),
    })),
    categoryPerformance: categoryPerformance.map((row) => ({
      category: row.category,
      eventCount: Number(row.eventCount),
      bookingCount: Number(row.bookingCount),
      revenue: Number(row.revenue),
    })),
    seatOccupancy,
    paymentMethodDistribution: paymentMethodDistribution.map((row) => ({
      method: row.method,
      count: Number(row.count),
      amount: Number(row.amount),
    })),
  };
}

export function listAdminBookings(): AdminBookingRow[] {
  const rows = getDatabase()
    .prepare(
      `SELECT b.id, b.user_id AS userId, u.email AS userEmail, b.event_id AS eventId,
              e.name AS eventName, b.ticket_count AS ticketCount, b.total_price AS totalPrice,
              b.status, b.booking_date AS bookingDate, b.payment_status AS paymentStatus
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN events e ON e.id = b.event_id
       ORDER BY b.id DESC`
    )
    .all() as AdminBookingRow[];
  return rows.map((row) => ({
    ...row,
    totalPrice: Number(row.totalPrice),
  }));
}

export function listAdminPayments(): AdminPaymentRow[] {
  const rows = getDatabase()
    .prepare(
      `SELECT p.id, p.booking_id AS bookingId, p.user_id AS userId, u.email AS userEmail,
              p.event_id AS eventId, e.name AS eventName, p.amount, p.method, p.status,
              p.transaction_ref AS transactionRef, p.created_at AS createdAt
       FROM demo_payments p
       JOIN users u ON u.id = p.user_id
       JOIN events e ON e.id = p.event_id
       ORDER BY p.id DESC`
    )
    .all() as AdminPaymentRow[];
  return rows.map((row) => ({
    ...row,
    amount: Number(row.amount),
  }));
}

export function listAdminReviews(status?: string): AdminReviewRow[] {
  const db = getDatabase();
  if (status) {
    return (
      db
        .prepare(
          `SELECT r.id, r.user_id AS userId, u.name AS userName, r.event_id AS eventId,
                  e.name AS eventName, r.rating, r.body,
                  r.moderation_status AS moderationStatus, r.created_at AS createdAt
           FROM reviews r
           JOIN users u ON u.id = r.user_id
           JOIN events e ON e.id = r.event_id
           WHERE r.moderation_status = ?
           ORDER BY r.id DESC`
        )
        .all(status) as AdminReviewRow[]
    );
  }

  return db
    .prepare(
      `SELECT r.id, r.user_id AS userId, u.name AS userName, r.event_id AS eventId,
              e.name AS eventName, r.rating, r.body,
              r.moderation_status AS moderationStatus, r.created_at AS createdAt
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       JOIN events e ON e.id = r.event_id
       ORDER BY r.id DESC`
    )
    .all() as AdminReviewRow[];
}

function mapPromo(row: {
  id: number;
  code: string;
  description: string | null;
  discount_type: 'percent' | 'flat';
  discount_value: number;
  event_id: number | null;
  max_redemptions: number | null;
  redemption_count: number;
  is_active: number;
  expires_at: string | null;
}): AdminPromoRow {
  return {
    id: row.id,
    code: row.code,
    description: row.description,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    eventId: row.event_id,
    maxRedemptions: row.max_redemptions,
    redemptionCount: Number(row.redemption_count),
    isActive: Boolean(row.is_active),
    expiresAt: row.expires_at,
  };
}

export function listPromos(): AdminPromoRow[] {
  const rows = getDatabase()
    .prepare(
      `SELECT id, code, description, discount_type, discount_value, event_id,
              max_redemptions, redemption_count, is_active, expires_at
       FROM promo_codes
       ORDER BY id DESC`
    )
    .all() as Array<{
    id: number;
    code: string;
    description: string | null;
    discount_type: 'percent' | 'flat';
    discount_value: number;
    event_id: number | null;
    max_redemptions: number | null;
    redemption_count: number;
    is_active: number;
    expires_at: string | null;
  }>;
  return rows.map(mapPromo);
}

export function createPromo(input: {
  code: string;
  description?: string | null;
  discountType: 'percent' | 'flat';
  discountValue: number;
  eventId?: number | null;
  maxRedemptions?: number | null;
  isActive?: boolean;
  expiresAt?: string | null;
}): AdminPromoRow {
  const db = getDatabase();
  const result = db
    .prepare(
      `INSERT INTO promo_codes (
         code, description, discount_type, discount_value, event_id,
         max_redemptions, redemption_count, is_active, expires_at
       ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .run(
      input.code.trim().toUpperCase(),
      input.description ?? null,
      input.discountType,
      input.discountValue,
      input.eventId ?? null,
      input.maxRedemptions ?? null,
      input.isActive === false ? 0 : 1,
      input.expiresAt ?? null
    );

  const row = db
    .prepare(
      `SELECT id, code, description, discount_type, discount_value, event_id,
              max_redemptions, redemption_count, is_active, expires_at
       FROM promo_codes WHERE id = ?`
    )
    .get(Number(result.lastInsertRowid)) as {
    id: number;
    code: string;
    description: string | null;
    discount_type: 'percent' | 'flat';
    discount_value: number;
    event_id: number | null;
    max_redemptions: number | null;
    redemption_count: number;
    is_active: number;
    expires_at: string | null;
  };
  return mapPromo(row);
}

export function updatePromo(
  promoId: number,
  input: {
    description?: string | null;
    discountValue?: number;
    maxRedemptions?: number | null;
    isActive?: boolean;
    expiresAt?: string | null;
    eventId?: number | null;
  }
): AdminPromoRow | null {
  const db = getDatabase();
  const existing = db
    .prepare(
      `SELECT id, code, description, discount_type, discount_value, event_id,
              max_redemptions, redemption_count, is_active, expires_at
       FROM promo_codes WHERE id = ?`
    )
    .get(promoId) as
    | {
        id: number;
        code: string;
        description: string | null;
        discount_type: 'percent' | 'flat';
        discount_value: number;
        event_id: number | null;
        max_redemptions: number | null;
        redemption_count: number;
        is_active: number;
        expires_at: string | null;
      }
    | undefined;
  if (!existing) return null;

  db.prepare(
    `UPDATE promo_codes
     SET description = ?,
         discount_value = ?,
         max_redemptions = ?,
         is_active = ?,
         expires_at = ?,
         event_id = ?
     WHERE id = ?`
  ).run(
    input.description !== undefined ? input.description : existing.description,
    input.discountValue !== undefined ? input.discountValue : existing.discount_value,
    input.maxRedemptions !== undefined ? input.maxRedemptions : existing.max_redemptions,
    input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
    input.expiresAt !== undefined ? input.expiresAt : existing.expires_at,
    input.eventId !== undefined ? input.eventId : existing.event_id,
    promoId
  );

  const row = db
    .prepare(
      `SELECT id, code, description, discount_type, discount_value, event_id,
              max_redemptions, redemption_count, is_active, expires_at
       FROM promo_codes WHERE id = ?`
    )
    .get(promoId) as {
    id: number;
    code: string;
    description: string | null;
    discount_type: 'percent' | 'flat';
    discount_value: number;
    event_id: number | null;
    max_redemptions: number | null;
    redemption_count: number;
    is_active: number;
    expires_at: string | null;
  };
  return mapPromo(row);
}

export function deletePromo(promoId: number): boolean {
  const result = getDatabase().prepare(`DELETE FROM promo_codes WHERE id = ?`).run(promoId);
  return result.changes > 0;
}

export function buildBookingsCsv(): string {
  const bookings = listAdminBookings();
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
