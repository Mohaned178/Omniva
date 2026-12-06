import { z } from 'zod';
import { LinkIdSchema } from './link.js';

/** The most links a record's Deletion confirms at once: far more than any record has. */
const MOST_SHOWN_LINKS = 10_000;

/**
 * Deleting a record (GLOSSARY.md, Deletion), once the user has seen its links: they go with it,
 * and the records at their other end stay. The request names every link the user was shown, so
 * a link made since then is never removed without being seen; nothing goes silently.
 */
export const DeleteRecordRequestSchema = z
  .object({ shownLinkIds: z.array(LinkIdSchema).max(MOST_SHOWN_LINKS) })
  .meta({ id: 'DeleteRecordRequest' });
export type DeleteRecordRequest = z.infer<typeof DeleteRecordRequestSchema>;
