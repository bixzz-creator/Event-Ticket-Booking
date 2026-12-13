export type NotificationType =
  | 'booking_confirmed'
  | 'payment_success'
  | 'booking_cancelled'
  | 'refund_processed';

export interface NotificationRecord {
  id: number;
  userId: number;
  type: NotificationType | string;
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
}

export interface DeliveryLogRecord {
  id: number;
  notificationId: number;
  userId: number;
  channel: 'email' | 'sms';
  recipient: string;
  subjectOrPreview: string;
  body: string;
  status: string;
  isSimulated: boolean;
  createdAt: string;
}

export const NOTIFICATION_DELIVERY_NOTICE =
  'EventHub simulated email/SMS delivery log — no external message providers are contacted.';

export function buildNotificationCopy(
  type: NotificationType,
  details: { eventName?: string; bookingId?: number; amount?: number } = {}
): { title: string; message: string } {
  const eventLabel = details.eventName ? ` for ${details.eventName}` : '';
  const bookingLabel = details.bookingId ? ` (booking #${details.bookingId})` : '';

  switch (type) {
    case 'booking_confirmed':
      return {
        title: 'Booking confirmed',
        message: `Your EventHub booking${eventLabel}${bookingLabel} is confirmed.`,
      };
    case 'payment_success':
      return {
        title: 'Payment successful',
        message: `Your demo payment${eventLabel}${bookingLabel} succeeded. No real money was charged.`,
      };
    case 'booking_cancelled':
      return {
        title: 'Booking cancelled',
        message: `Your booking${eventLabel}${bookingLabel} has been cancelled and seats were restored.`,
      };
    case 'refund_processed':
      return {
        title: 'Refund processed',
        message: `A simulated refund${eventLabel}${bookingLabel} was recorded. No real bank transfer occurred.`,
      };
    default:
      return {
        title: 'EventHub update',
        message: 'You have a new EventHub notification.',
      };
  }
}

export function buildSimulatedSmsRecipient(email: string): string {
  const digits = email.replace(/\D/g, '');
  const suffix = (digits || '0000000000').slice(-10).padStart(10, '0');
  return `+91-DEMO-${suffix}`;
}
