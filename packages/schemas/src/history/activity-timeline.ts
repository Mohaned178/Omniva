import { z } from 'zod';
import { ACTIVITY_ACTIONS } from './record-history.js';

/** The most entries one page of the Activity Timeline holds. */
export const ACTIVITY_TIMELINE_MAX_ENTRIES = 200;
export const ACTIVITY_TIMELINE_DEFAULT_ENTRIES = 50;

export const ActivityTimelineQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ACTIVITY_TIMELINE_MAX_ENTRIES)
    .default(ACTIVITY_TIMELINE_DEFAULT_ENTRIES),
});
export type ActivityTimelineQuery = z.infer<typeof ActivityTimelineQuerySchema>;

/**
 * One change on the workspace's Activity Timeline. It points at its record, whose title is read
 * as it is now, rather than copying any content (ADR 0004).
 */
export const TimelineEntrySchema = z
  .object({
    id: z.string(),
    action: z.enum(ACTIVITY_ACTIONS),
    /**
     * The record changed; null for an import, which made many (see `importBatchId`), and once
     * the record is deleted, when the entry says only that a record was.
     */
    recordId: z.string().nullable(),
    recordTitle: z.string().nullable(),
    /** The import batch an import or its undoing is of; null for any other change. */
    importBatchId: z.string().nullable(),
    /** How many records the import batch made; null for any other change. */
    importedCount: z.int().min(0).nullable(),
    /** The user who made the change; null when Omniva made it ("by Omniva"). */
    actorUserId: z.string().nullable(),
    occurredAt: z.iso.datetime(),
    /** The automatic change the entry made or undid; null for the user's own changes. */
    automaticChangeId: z.string().nullable(),
    /** Whether the user can undo this entry's automatic change now. */
    isUndoable: z.boolean(),
    /** Whether the import an entry is of (or of its undoing) has been undone; false otherwise. */
    isUndone: z.boolean(),
  })
  .meta({ id: 'TimelineEntry' });
export type TimelineEntry = z.infer<typeof TimelineEntrySchema>;

/** The workspace's latest changes, newest first (GLOSSARY.md, Activity Timeline). */
export const WorkspaceActivitySchema = z
  .object({ entries: z.array(TimelineEntrySchema) })
  .meta({ id: 'WorkspaceActivity' });
export type WorkspaceActivity = z.infer<typeof WorkspaceActivitySchema>;
