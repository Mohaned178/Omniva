import { z } from 'zod';
import { AcknowledgeImplausibleDatesSchema } from './acknowledge-implausible-dates.js';
import { RecordFieldsSchema } from './record-fields.js';
import { RecordRecurrenceSchema } from './record-recurrence.js';
import { RecordReminderRulesSchema } from './record-reminder-rules.js';
import { RecordTitleSchema } from './record-title.js';

/**
 * A change to a record. `fields`, when given, replaces all of the record's fields, so a field
 * left out is cleared; `reminderRules` likewise replaces all of its reminder rules, and
 * `recurrence` its recurrence, which null clears.
 */
export const UpdateRecordRequestSchema = z
  .object({
    title: RecordTitleSchema.optional(),
    fields: RecordFieldsSchema.optional(),
    reminderRules: RecordReminderRulesSchema.optional(),
    recurrence: RecordRecurrenceSchema.nullable().optional(),
    acknowledgeImplausibleDates: AcknowledgeImplausibleDatesSchema,
  })
  .refine(
    ({ title, fields, reminderRules, recurrence }) =>
      title !== undefined ||
      fields !== undefined ||
      reminderRules !== undefined ||
      recurrence !== undefined,
    { error: 'Nothing to change' },
  )
  .meta({ id: 'UpdateRecordRequest' });
export type UpdateRecordRequest = z.infer<typeof UpdateRecordRequestSchema>;
