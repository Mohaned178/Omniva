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
  /** The user marked a repeating Task done, and its due date moved on to the next occurrence. */
  'done_repeating',
  'linked',
  'unlinked',
  'file_attached',
  'imported',
  'import_undone',
  /** The user deleted a record; the entry keeps nothing of it but that fact (ADR 0004). */
  'deleted',
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

/** What a field held before or after a change; null when it held nothing. */
export const ChangedValueSchema = z.union([z.string(), z.number(), z.array(z.string()), z.null()]);
export type ChangedValue = z.infer<typeof ChangedValueSchema>;

/** What a record's history calls its Cover photo, which it names by the file's id alone (ADR 0004). */
export const COVER_FILE_CHANGE = 'coverFile';

/**
 * One thing a change altered, for a record's own history (spec K134). `field` is `title`,
 * `tags`, `lifecycleState`, `fields.<key>` or `customFields.<label>`. Kept on the entry, not on
 * the record, so deleting the record takes it away (ADR 0004).
 */
export const FieldChangeSchema = z
  .object({
    field: z.string(),
    before: ChangedValueSchema,
    after: ChangedValueSchema,
    /**
     * True for a Sensitive field (GLOSSARY.md): the change is named, but what it held before
     * and after is kept off the timeline, so both are null (ADR 0013).
     */
    isWithheld: z.literal(true).optional(),
  })
  .meta({ id: 'FieldChange' });
export type FieldChange = z.infer<typeof FieldChangeSchema>;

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
    /**
     * Whether the member can undo the automatic change now: it is not undone already, the record
     * still shows what it left, and the member may undo. False for every other entry.
     */
    isUndoable: z.boolean(),
    /** What the change altered, before and after; empty when it altered nothing shown here. */
    changes: z.array(FieldChangeSchema),
  })
  .meta({ id: 'ActivityEntry' });
export type ActivityEntry = z.infer<typeof ActivityEntrySchema>;
/** An entry as the timeline keeps it, before the record says whether its change can be undone. */
export type StoredActivityEntry = Omit<ActivityEntry, 'isUndoable'>;

/** A record's own changes, oldest first (GLOSSARY.md, Activity Timeline). */
export const RecordHistorySchema = z
  .object({ entries: z.array(ActivityEntrySchema) })
  .meta({ id: 'RecordHistory' });
export type RecordHistory = z.infer<typeof RecordHistorySchema>;
