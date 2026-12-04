import { z } from 'zod';
import { RecordIdSchema, RelationshipSchema } from '@omniva/schemas';
import type { DigestContent } from './digest-content.js';

const KeyDateReferenceSchema = z.object({
  recordId: RecordIdSchema,
  fieldKey: z.string(),
  precision: z.enum(['exact', 'month']),
  date: z.iso.date(),
});

/**
 * What a recorded digest holds: which records and Key dates it named, never their titles or
 * any other content, so a record deleted since leaves nothing of itself in it (ADR 0004). The
 * insight is a count and a period, with no record's content in it.
 */
export const StoredDigestEntriesSchema = z.object({
  comingUp: z.array(KeyDateReferenceSchema),
  decisions: z.array(KeyDateReferenceSchema),
  inboxCaptures: z.int().min(0),
  connectionSuggestions: z.array(
    z.object({ recordId: RecordIdSchema, ruleId: z.string(), relationship: RelationshipSchema }),
  ),
  insight: z.string().nullable(),
  leftOut: z.object({ comingUp: z.int().min(0), decisions: z.int().min(0) }),
});
export type StoredDigestEntries = z.infer<typeof StoredDigestEntriesSchema>;

/** The digest as it is recorded: its content without the words that name its records. */
export function entriesOf(content: DigestContent): StoredDigestEntries {
  const keyDate = ({ recordId, fieldKey, precision, date }: DigestContent['comingUp'][number]) => ({
    recordId,
    fieldKey,
    precision,
    date,
  });
  return {
    comingUp: content.comingUp.map(keyDate),
    decisions: content.decisions.map(keyDate),
    inboxCaptures: content.inboxCaptures,
    connectionSuggestions: content.connectionSuggestions.map(
      ({ recordId, ruleId, relationship }) => ({ recordId, ruleId, relationship }),
    ),
    insight: content.insight,
    leftOut: content.leftOut,
  };
}
