import { z } from 'zod';
import { RecordSchema } from '../records/record.js';
import { RecordTitleSchema } from '../records/record-title.js';

/** The most services one request adds, so a slip cannot flood a workspace. */
export const MAX_CHECKLIST_SERVICES = 100;

const CategoryKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/)
  .max(64);

/** A category of common services, with their names; never a price (GLOSSARY.md, Checklist). */
export const ChecklistCategorySchema = z
  .object({ key: CategoryKeySchema, services: z.array(z.string()) })
  .meta({ id: 'ChecklistCategory' });

/** The common categories and named services Omniva offers for adding many subscriptions. */
export const ChecklistSchema = z
  .object({ categories: z.array(ChecklistCategorySchema) })
  .meta({ id: 'Checklist' });
export type Checklist = z.infer<typeof ChecklistSchema>;

/** The services the user ticked, each named with the category it was offered under. */
export const AddFromChecklistRequestSchema = z
  .object({
    services: z
      .array(z.object({ categoryKey: CategoryKeySchema, name: RecordTitleSchema }))
      .min(1)
      .max(MAX_CHECKLIST_SERVICES),
  })
  .meta({ id: 'AddFromChecklistRequest' });
export type AddFromChecklistRequest = z.infer<typeof AddFromChecklistRequestSchema>;

/**
 * What adding from the checklist did: the subscriptions made, each with a name and no price
 * yet, and the names of those the user already had, which it left alone.
 */
export const AddedFromChecklistSchema = z
  .object({ added: z.array(RecordSchema), alreadyThere: z.array(z.string()) })
  .meta({ id: 'AddedFromChecklist' });
export type AddedFromChecklist = z.infer<typeof AddedFromChecklistSchema>;
