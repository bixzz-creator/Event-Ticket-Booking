import { phase1EventMetadataMigration } from './001_phase1_event_metadata';
import { phase2SeatingCheckoutMigration } from './002_phase2_seating_checkout';
import { phase4TicketsRefundsMigration } from './003_phase4_tickets_refunds';
import { phase5UserAccountMigration } from './004_phase5_user_account';
import { phase6NotificationsSupportMigration } from './005_phase6_notifications_support';
import { phase7AdminAnalyticsMigration } from './006_phase7_admin_analytics';
import type { Migration } from './types';

export const registeredMigrations: Migration[] = [
  phase1EventMetadataMigration,
  phase2SeatingCheckoutMigration,
  phase4TicketsRefundsMigration,
  phase5UserAccountMigration,
  phase6NotificationsSupportMigration,
  phase7AdminAnalyticsMigration,
];
