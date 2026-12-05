import { z } from 'zod';
import { FileIdSchema } from '../files/file-id.js';
import { RecordSchema } from '../records/record.js';
import { RecordIdSchema } from '../records/record-id.js';
import { RelationshipSchema } from '../records/relationship.js';
import { TypeDefinitionSchema } from '../records/type-definition.js';

export const FULL_EXPORT_FORMAT = 'omniva-full-export';
/** Raised only when the shape changes in a way a reader of an older export would not follow. */
export const FULL_EXPORT_FORMAT_VERSION = 1;

/** A file in the ZIP, and which record or Capture it belongs to. */
export const ExportedFileSchema = z.object({
  id: FileIdSchema,
  name: z.string(),
  mediaType: z.string(),
  sizeBytes: z.int().min(0),
  uploadedAt: z.iso.datetime(),
  recordId: RecordIdSchema.nullable(),
  captureId: z.uuid().nullable(),
  /** Where the file is in the ZIP, from its top folder. */
  path: z.string(),
});
export type ExportedFile = z.infer<typeof ExportedFileSchema>;

export const ExportedLinkSchema = z.object({
  id: z.uuid(),
  fromRecordId: RecordIdSchema,
  toRecordId: RecordIdSchema,
  relationship: RelationshipSchema,
  createdAt: z.iso.datetime(),
});
export type ExportedLink = z.infer<typeof ExportedLinkSchema>;

export const ExportedCaptureSchema = z.object({
  id: z.uuid(),
  text: z.string().nullable(),
  hintRecordId: RecordIdSchema.nullable(),
  dateHint: z.string().nullable(),
  capturedAt: z.iso.datetime(),
  sortedAt: z.iso.datetime().nullable(),
  sortedRecordId: RecordIdSchema.nullable(),
  email: z.object({ sender: z.string(), subject: z.string() }).nullable(),
});
export type ExportedCapture = z.infer<typeof ExportedCaptureSchema>;

/**
 * The complete, re-importable JSON of a Full export (GLOSSARY.md, spec L137): everything the
 * user made, so Omniva can read it back in. What Omniva derives from it, such as Key dates,
 * reminder schedules, search and Insights, is rebuilt from the records and is not in it.
 */
export const FullExportDocumentSchema = z.object({
  format: z.literal(FULL_EXPORT_FORMAT),
  version: z.literal(FULL_EXPORT_FORMAT_VERSION),
  exportedAt: z.iso.datetime(),
  /** The Types the user made; the built-in ones are Omniva's own and are named by key. */
  customTypes: z.array(TypeDefinitionSchema),
  /** Every record, archived and disposed ones too, with its Sensitive fields opened. */
  records: z.array(RecordSchema),
  links: z.array(ExportedLinkSchema),
  captures: z.array(ExportedCaptureSchema),
  files: z.array(ExportedFileSchema),
});
export type FullExportDocument = z.infer<typeof FullExportDocumentSchema>;
