import { z } from 'zod';

/**
 * What happened to a record, as the Activity Timeline tells it. Omniva itself rolls renewals
 * forward and expires records (GLOSSARY.md, Automatic change); the user can undo either.
 */
export const ACTIVITY_ACTIONS = [
  'created',
  'updated',
  'archived',
  'unarchived',
  'rolled_forward',
  'expired',
  'undone',
  'linked',
  'unlinked',
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

/**
 * One change on the Activity Timeline. It refers to the record rather than copying its
 * content (ADR 0004).
 */
export const ActivityEntrySchema = z
  .object({
    id: z.string(),
    action: z.enum(ACTIVITY_ACTIONS),
    /** The user who made the change; null when Omniva made it ("by Omniva"). */
    actorUserId: z.string().nullable(),
    occurredAt: z.iso.datetime(),
    /**
     * The automatic change the entry made or undid, which the user can undo through it;
     * null for the user's own changes.
     */
    automaticChangeId: z.string().nullable(),
  })
  .meta({ id: 'ActivityEntry' });
export type ActivityEntry = z.infer<typeof ActivityEntrySchema>;

/** A record's own changes, oldest first (GLOSSARY.md, Activity Timeline). */
export const RecordHistorySchema = z
  .object({ entries: z.array(ActivityEntrySchema) })
  .meta({ id: 'RecordHistory' });
export type RecordHistory = z.infer<typeof RecordHistorySchema>;
