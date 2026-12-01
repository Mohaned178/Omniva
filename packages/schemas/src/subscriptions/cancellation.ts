import { z } from 'zod';
import { RecordSchema } from '../records/record.js';

/**
 * A cancellation started (GLOSSARY.md, Cancellation): how to cancel from the user's own notes
 * on the record, or null when they wrote none, the Task made to do it, and the Obligation,
 * which is now ending and ends only when the user confirms it.
 */
export const CancellationStartedSchema = z
  .object({
    howToCancel: z.string().nullable(),
    task: RecordSchema,
    record: RecordSchema,
  })
  .meta({ id: 'CancellationStarted' });
export type CancellationStarted = z.infer<typeof CancellationStartedSchema>;
