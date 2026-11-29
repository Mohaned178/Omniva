import { z } from 'zod';
import { CustomFieldsSchema } from './custom-field.js';
import { AcknowledgeImplausibleDatesSchema } from './acknowledge-implausible-dates.js';
import { RecordFieldsSchema } from './record-fields.js';
import { RecordRecurrenceSchema } from './record-recurrence.js';
import { RecordReminderRulesSchema } from './record-reminder-rules.js';
import { RecordTagsSchema } from './record-tags.js';
import { RecordTitleSchema } from './record-title.js';

/**
 * A change to a record. `fields`, when given, replaces all of the record's fields, so a field
 * left out is cleared; `reminderRules` likewise replaces all of its reminder rules, and
 * `recurrence` its recurrence, which null clears. Given `tags` and `customFields` replace the
 * record's own as a whole too.
 */
export const UpdateRecordRequestSchema = z
  .object({
    title: RecordTitleSchema.optional(),
    fields: RecordFieldsSchema.optional(),
    tags: RecordTagsSchema.optional(),
    customFields: CustomFieldsSchema.optional(),
    reminderRules: RecordReminderRulesSchema.optional(),
    recurrence: RecordRecurrenceSchema.nullable().optional(),
    acknowledgeImplausibleDates: AcknowledgeImplausibleDatesSchema,
  })
  .refine(
    ({ title, fields, tags, customFields, reminderRules, recurrence }) =>
      title !== undefined ||
      fields !== undefined ||
      tags !== undefined ||
      customFields !== undefined ||
      reminderRules !== undefined ||
      recurrence !== undefined,
    { error: 'Nothing to change' },
  )
  .meta({ id: 'UpdateRecordRequest' });
export type UpdateRecordRequest = z.infer<typeof UpdateRecordRequestSchema>;
