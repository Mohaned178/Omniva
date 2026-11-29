import { z } from 'zod';
import { RecordIdSchema } from './record-id.js';
import { RelationshipSchema } from './relationship.js';
import { TypeKeySchema } from './type-key.js';

/** Another record, as far as a Link or a connection suggestion needs to name it. */
export const LinkedRecordSchema = z
  .object({ id: RecordIdSchema, title: z.string(), typeKey: TypeKeySchema })
  .meta({ id: 'LinkedRecord' });
export type LinkedRecord = z.infer<typeof LinkedRecordSchema>;

/**
 * A Link seen from one of its records (GLOSSARY.md, Link). `outgoing` means this record is
 * the link's "from" end (it covers the other); `incoming` means it is the "to" end (the other
 * covers it). Both ends see the same Link.
 */
export const LinkSchema = z
  .object({
    id: z.uuid(),
    relationship: RelationshipSchema,
    direction: z.enum(['outgoing', 'incoming']),
    record: LinkedRecordSchema,
  })
  .meta({ id: 'Link' });
export type LinkView = z.infer<typeof LinkSchema>;

export const RecordLinksSchema = z
  .object({ links: z.array(LinkSchema) })
  .meta({ id: 'RecordLinks' });
export type RecordLinks = z.infer<typeof RecordLinksSchema>;

/** A new Link from the record in the path to another record of the same workspace. */
export const CreateLinkRequestSchema = z
  .object({ toRecordId: RecordIdSchema, relationship: RelationshipSchema })
  .meta({ id: 'CreateLinkRequest' });
export type CreateLinkRequest = z.infer<typeof CreateLinkRequestSchema>;

export const LinkIdSchema = z.uuid().meta({ id: 'LinkId' });
