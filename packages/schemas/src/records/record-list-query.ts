import { z } from 'zod';
import { LifeModuleSchema } from './life-module.js';
import { TagFilterSchema } from './record-tags.js';

/**
 * Which records a list shows: those of one module (their home or one that also shows them),
 * or of every module when none is named; with a `tag`, only those carrying it. Either the ones
 * in use or, with `archived`, the ones put away.
 */
export const RecordListQuerySchema = z.object({
  module: LifeModuleSchema.optional(),
  tag: TagFilterSchema.optional(),
  archived: z.stringbool().default(false),
});
export type RecordListQuery = z.infer<typeof RecordListQuerySchema>;
