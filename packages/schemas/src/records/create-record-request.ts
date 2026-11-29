import { z } from 'zod';
import { CustomFieldsSchema } from './custom-field.js';
import { AcknowledgeImplausibleDatesSchema } from './acknowledge-implausible-dates.js';
import { RecordFieldsSchema } from './record-fields.js';
import { RecordRecurrenceSchema } from './record-recurrence.js';
import { RecordReminderRulesSchema } from './record-reminder-rules.js';
import { RecordTagsSchema } from './record-tags.js';
import { RecordTitleSchema } from './record-title.js';
import { TypeKeySchema } from './type-key.js';

/**
 * A new record of a Type; the fields and reminder rules are validated against that Type's
 * definition. Without reminder rules, the record gets its Type's defaults, less any that would
 * come before the previous occurrence of a recurrence. Without a recurrence, nothing repeats.
 * Without tags or custom fields, the record has none.
 */
export const CreateRecordRequestSchema = z
  .object({
    typeKey: TypeKeySchema,
    title: RecordTitleSchema,
    fields: RecordFieldsSchema,
    tags: RecordTagsSchema.optional(),
    customFields: CustomFieldsSchema.optional(),
    reminderRules: RecordReminderRulesSchema.optional(),
    recurrence: RecordRecurrenceSchema.optional(),
    acknowledgeImplausibleDates: AcknowledgeImplausibleDatesSchema,
  })
  .meta({ id: 'CreateRecordRequest' });
export type CreateRecordRequest = z.infer<typeof CreateRecordRequestSchema>;
