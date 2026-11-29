import { z } from 'zod';

/** How many tags one record may carry. */
const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 40;

/**
 * A record's tags, replacing those it had. Omniva keeps them trimmed, in lower case and once
 * each (`normalizedTags`), so a filter by tag finds the record however the tag was typed.
 */
export const RecordTagsSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_TAG_LENGTH)
  .array()
  .max(MAX_TAGS)
  .meta({ id: 'RecordTags' });
export type RecordTags = z.infer<typeof RecordTagsSchema>;

/** The tag a filter looks for. */
export const TagFilterSchema = z.string().trim().min(1).max(MAX_TAG_LENGTH);
