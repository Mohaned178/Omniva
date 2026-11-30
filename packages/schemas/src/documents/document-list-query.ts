import { z } from 'zod';
import { TypeKeySchema } from '../records/type-key.js';
import { TagFilterSchema } from '../records/record-tags.js';

/**
 * The smart views over Documents (GLOSSARY.md, Smart view): documents are found by what they
 * are, never by a folder they were put in.
 */
export const DOCUMENT_VIEWS = ['expiring_soon', 'without_link', 'recently_added'] as const;
export const DocumentViewSchema = z.enum(DOCUMENT_VIEWS);
export type DocumentView = z.infer<typeof DocumentViewSchema>;

/**
 * Which documents a list shows: those of a smart view, of one Type, or carrying a tag; with
 * none of these, every document in use.
 */
export const DocumentListQuerySchema = z.object({
  view: DocumentViewSchema.optional(),
  typeKey: TypeKeySchema.optional(),
  tag: TagFilterSchema.optional(),
});
export type DocumentListQuery = z.infer<typeof DocumentListQuerySchema>;
