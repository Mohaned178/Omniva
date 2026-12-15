import { z } from 'zod';
import { RecordSchema } from './record.js';
import { RecordIdSchema } from './record-id.js';
import { RecordTitleSchema } from './record-title.js';
import { FieldKeySchema } from './type-definition.js';

/** A Task to find a Key date the user marked missing (spec story 44), named by the date it finds. */
export const FindDateTaskRequestSchema = z
  .object({
    recordId: RecordIdSchema,
    fieldKey: FieldKeySchema,
    /** What the Task is called; only used when a new Task is made. */
    title: RecordTitleSchema,
  })
  .meta({ id: 'FindDateTaskRequest' });
export type FindDateTaskRequest = z.infer<typeof FindDateTaskRequestSchema>;

/** The open Task that finds the date: the one made now, or the one made before. */
export const FindDateTaskSchema = z
  .object({
    task: RecordSchema,
    /** False when an open Task for this date already existed, so no other was made. */
    isNew: z.boolean(),
  })
  .meta({ id: 'FindDateTask' });
export type FindDateTask = z.infer<typeof FindDateTaskSchema>;
