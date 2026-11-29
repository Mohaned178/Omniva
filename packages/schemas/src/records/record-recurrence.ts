import { parseRecurrenceRule } from '@omniva/domain-rules';
import { z } from 'zod';

/** Longer than any rule Omniva writes, so nothing longer is worth reading. */
const MAX_RULE_LENGTH = 64;

/** An iCalendar RRULE of the kind Omniva repeats by: FREQ, and an INTERVAL up to 99. */
export const RecurrenceRuleSchema = z
  .string()
  .max(MAX_RULE_LENGTH)
  .refine((text) => parseRecurrenceRule(text) !== undefined, 'A rule such as FREQ=MONTHLY')
  .meta({ id: 'RecurrenceRule', example: 'FREQ=MONTHLY;INTERVAL=1' });

/**
 * How a record's Key date repeats (GLOSSARY.md, Recurrence), counted from the day that date
 * holds. Whether it renews automatically is said of an Obligation, and only of one
 * (GLOSSARY.md, Auto-renewing); the record's Type decides which Key date repeats.
 */
export const RecordRecurrenceSchema = z
  .object({ rule: RecurrenceRuleSchema, isAutoRenewing: z.boolean().optional() })
  .meta({ id: 'RecordRecurrence' });
export type RecordRecurrence = z.infer<typeof RecordRecurrenceSchema>;
