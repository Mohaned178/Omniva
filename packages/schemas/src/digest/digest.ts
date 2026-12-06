import { z } from 'zod';
import { RecordIdSchema } from '../records/record-id.js';
import { RelationshipSchema } from '../records/relationship.js';
import { FieldKeySchema } from '../records/type-definition.js';

/** How often the user receives a digest (spec E59). */
export const DigestCadenceSchema = z
  .enum(['weekly', 'fortnightly', 'monthly'])
  .meta({ id: 'DigestCadence', example: 'weekly' });
export type DigestCadence = z.infer<typeof DigestCadenceSchema>;

/** How the user has the digest (spec E59, E62, E64); weekly, with everything on, until they choose. */
export const DigestSettingsSchema = z
  .object({
    cadence: DigestCadenceSchema,
    suggestsConnections: z.boolean().describe('Whether the digest offers connection suggestions'),
    saysWhenQuiet: z
      .boolean()
      .describe('Whether a week with nothing for the user still sends its one line'),
  })
  .meta({ id: 'DigestSettings' });
export type DigestSettings = z.infer<typeof DigestSettingsSchema>;

export const UpdateDigestSettingsRequestSchema = DigestSettingsSchema.meta({
  id: 'UpdateDigestSettingsRequest',
});
export type UpdateDigestSettingsRequest = z.infer<typeof UpdateDigestSettingsRequestSchema>;

/**
 * A Key date in the digest. The user acts on it (done, snooze) with the reminder endpoint, which
 * names the record, the Key date and this day, and opens the record from its id.
 */
export const DigestKeyDateEntrySchema = z
  .object({
    recordId: RecordIdSchema,
    recordTitle: z.string(),
    fieldKey: FieldKeySchema,
    precision: z.enum(['exact', 'month']),
    /** The exact day, or the first of the month for a month-only date. */
    date: z.iso.date(),
    /** Whole days from the digest's day; negative once the date has passed. */
    daysUntil: z.int(),
  })
  .meta({ id: 'DigestKeyDateEntry' });
export type DigestKeyDateEntry = z.infer<typeof DigestKeyDateEntrySchema>;

/** A record the digest asks the user to connect, and the rule that asks (spec E60, G80). */
export const DigestConnectionSuggestionSchema = z
  .object({
    recordId: RecordIdSchema,
    recordTitle: z.string(),
    ruleId: z.string(),
    relationship: RelationshipSchema,
  })
  .meta({ id: 'DigestConnectionSuggestion' });
export type DigestConnectionSuggestion = z.infer<typeof DigestConnectionSuggestionSchema>;

/** The digest as the app shows it (spec E60, E61). */
export const DigestSchema = z
  .object({
    id: z.string(),
    /** The digest day it is for, in the user's time zone. */
    dueOn: z.iso.date(),
    cadence: DigestCadenceSchema,
    isQuietWeek: z.boolean(),
    comingUp: z.array(DigestKeyDateEntrySchema),
    /** Keep-or-cancel decisions before renewals and trials end. */
    decisions: z.array(DigestKeyDateEntrySchema),
    /** How many Captures wait in the Inbox to be sorted. */
    inboxCaptures: z.int().min(0),
    connectionSuggestions: z.array(DigestConnectionSuggestionSchema).max(2),
    insight: z.string().nullable(),
    /** What the digest left out to stay short: more coming up and more to decide. */
    leftOut: z.object({ comingUp: z.int().min(0), decisions: z.int().min(0) }),
  })
  .meta({ id: 'Digest' });
export type Digest = z.infer<typeof DigestSchema>;

/** The latest digest, or none yet. */
export const LatestDigestSchema = z
  .object({ digest: DigestSchema.nullable() })
  .meta({ id: 'LatestDigest' });
export type LatestDigest = z.infer<typeof LatestDigestSchema>;
