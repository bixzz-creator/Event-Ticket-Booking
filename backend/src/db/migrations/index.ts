import { phase1EventMetadataMigration } from './001_phase1_event_metadata';
import type { Migration } from './types';

export const registeredMigrations: Migration[] = [phase1EventMetadataMigration];
