import { phase1EventMetadataMigration } from './001_phase1_event_metadata';
import { phase2SeatingCheckoutMigration } from './002_phase2_seating_checkout';
import { phase4TicketsRefundsMigration } from './003_phase4_tickets_refunds';
import type { Migration } from './types';

export const registeredMigrations: Migration[] = [
  phase1EventMetadataMigration,
  phase2SeatingCheckoutMigration,
  phase4TicketsRefundsMigration,
];
