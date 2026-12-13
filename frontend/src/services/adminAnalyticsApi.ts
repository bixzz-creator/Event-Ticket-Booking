import { apiRequest, getStoredToken, resolveApiUrl } from './api';

export interface AdminAnalyticsSummary {
  users: number;
  events: number;
  confirmedBookings: number;
  cancelledBookings: number;
  simulatedRevenue: number;
  refundCount: number;
  refundAmount: number;
}

export interface AdminAnalyticsPayload {
  summary: AdminAnalyticsSummary;
  popularEvents: Array<{
    eventId: number;
    eventName: string;
    bookingCount: number;
    revenue: number;
  }>;
  categoryPerformance: Array<{
    category: string;
    eventCount: number;
    bookingCount: number;
    revenue: number;
  }>;
  seatOccupancy: Array<{
    eventId: number;
    eventName: string;
    capacity: number;
    bookedSeats: number;
    occupancyPercent: number;
  }>;
  paymentMethodDistribution: Array<{
    method: string;
    count: number;
    amount: number;
  }>;
}

export interface AdminPromo {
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

export interface AdminBookingRow {
  id: number;
  userEmail: string;
  eventName: string;
  status: string;
  totalPrice: number;
  ticketCount: number;
  bookingDate: string;
}

export interface AdminPaymentRow {
  id: number;
  method: string;
  amount: number;
  status: string;
  transactionRef: string;
  userEmail: string;
  eventName: string;
}

export interface AdminReviewRow {
  id: number;
  eventName: string;
  userName: string;
  rating: number;
  body: string;
  moderationStatus: string;
}

export function getAdminAnalyticsApi(): Promise<AdminAnalyticsPayload> {
  return apiRequest<AdminAnalyticsPayload>('/api/admin/analytics');
}

export function listAdminPromosApi(): Promise<{ promos: AdminPromo[] }> {
  return apiRequest<{ promos: AdminPromo[] }>('/api/admin/promos');
}

export function createAdminPromoApi(body: {
  code: string;
  description?: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  maxRedemptions?: number | null;
  isActive?: boolean;
}): Promise<{ promo: AdminPromo }> {
  return apiRequest<{ promo: AdminPromo }>('/api/admin/promos', {
    method: 'POST',
    body,
  });
}

export function listAdminBookingsApi(): Promise<{ bookings: AdminBookingRow[] }> {
  return apiRequest<{ bookings: AdminBookingRow[] }>('/api/admin/bookings');
}

export function listAdminPaymentsApi(): Promise<{ payments: AdminPaymentRow[] }> {
  return apiRequest<{ payments: AdminPaymentRow[] }>('/api/admin/payments');
}

export interface AdminAuditLog {
  id: number;
  action: string;
  entityType: string;
  entityId: number | null;
  adminEmail: string | null;
  createdAt: string;
}

export function listAdminAuditLogsApi(): Promise<{ logs: AdminAuditLog[] }> {
  return apiRequest<{ logs: AdminAuditLog[] }>('/api/admin/audit-logs');
}

export function listAdminReviewsApi(): Promise<{ reviews: AdminReviewRow[] }> {
  return apiRequest<{ reviews: AdminReviewRow[] }>('/api/admin/reviews');
}

export function moderateAdminReviewApi(
  reviewId: number,
  moderationStatus: 'pending' | 'approved' | 'hidden'
): Promise<{ review: { id: number; moderationStatus: string } }> {
  return apiRequest<{ review: { id: number; moderationStatus: string } }>(
    `/api/admin/reviews/${reviewId}/moderate`,
    {
      method: 'PATCH',
      body: { moderationStatus },
    }
  );
}

export function verifyAdminTicketApi(ticketRef: string): Promise<{
  valid?: boolean;
  ticket?: { ticketRef: string; status: string; eventName?: string };
  error?: string;
}> {
  return apiRequest('/api/admin/tickets/verify', {
    method: 'POST',
    body: { ticketRef },
  });
}

export async function exportAdminBookingsCsvApi(): Promise<Blob> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(resolveApiUrl('/api/admin/reports/export?type=bookings'), {
    headers,
  });
  if (!response.ok) {
    throw new Error('Failed to export CSV');
  }
  return response.blob();
}
