import { ACTIVITY_ACTIONS } from '@omniva/schemas';
import { z } from 'zod';

/**
 * A change to a record's derived Key dates alone, with nothing on the Activity Timeline: a
 * recurring Event's occurrence passed and its next one took its place.
 */
const MOVED_TO_NEXT_OCCURRENCE = 'moved_to_next_occurrence';

/**
 * A durable change notification (ADR 0008): one change to one record, saved in the same
 * transaction as the change and passed on by the worker to every module that reacts to record
 * changes. Identifiers only, never record content (CODING_STANDARDS §7); a module that needs
 * the record reads it.
 */
export const RecordChangeNotificationSchema = z.object({
  workspaceId: z.string(),
  recordId: z.string(),
  action: z.enum([...ACTIVITY_ACTIONS, MOVED_TO_NEXT_OCCURRENCE]),
  occurredAt: z.iso.datetime(),
});
export type RecordChangeNotification = z.infer<typeof RecordChangeNotificationSchema>;
