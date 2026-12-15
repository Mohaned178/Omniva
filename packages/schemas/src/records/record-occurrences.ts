import { z } from 'zod';
import { FieldKeySchema } from './type-definition.js';

/**
 * One day a record's Key date falls on (GLOSSARY.md, Occurrence). A Timed Event's occurrence
 * also has the instant it starts and the time zone it keeps; any other has neither, as a day
 * with no time zone of its own.
 */
export const OccurrenceSchema = z
  .object({
    fieldKey: FieldKeySchema,
    date: z.iso.date(),
    /** A month-only date's occurrence is the first of its month. */
    precision: z.enum(['exact', 'month']),
    startsAt: z.iso.datetime().nullable(),
    timeZone: z.string().nullable(),
    /**
     * The day the occurrence's reminder is snoozed until, while the snooze still holds it back;
     * null otherwise. Never later than the occurrence's date (GLOSSARY.md, Snoozed).
     */
    snoozedUntil: z.iso.date().nullable(),
  })
  .meta({ id: 'Occurrence' });
export type Occurrence = z.infer<typeof OccurrenceSchema>;

/** A record's occurrences in the occurrence window, soonest first (GLOSSARY.md, Occurrence window). */
export const RecordOccurrencesSchema = z
  .object({ occurrences: z.array(OccurrenceSchema) })
  .meta({ id: 'RecordOccurrences' });
export type RecordOccurrences = z.infer<typeof RecordOccurrencesSchema>;
