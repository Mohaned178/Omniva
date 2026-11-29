import { z } from 'zod';
import { RecordIdSchema } from '../records/record-id.js';
import { FileIdSchema } from './file-id.js';

/**
 * Where a stored file stands: `scanning` until the malware scan finishes, `available` once it
 * found nothing, `infected` when it found malware and the file was thrown away (GLOSSARY.md,
 * Stored file). Only an available file can be previewed or downloaded.
 */
export const FILE_STATUSES = ['scanning', 'available', 'infected'] as const;
export const FileStatusSchema = z.enum(FILE_STATUSES);
export type FileStatus = z.infer<typeof FileStatusSchema>;

/** One uploaded file. It names no storage location: the bytes are reached by a signed link. */
export const StoredFileSchema = z
  .object({
    id: FileIdSchema,
    /** The record the file is attached to; null while it is attached to none. */
    recordId: RecordIdSchema.nullable(),
    name: z.string(),
    mediaType: z.string(),
    sizeBytes: z.number().int().nonnegative(),
    status: FileStatusSchema,
    /** Whether an image or PDF preview can be shown; only an available file ever can. */
    isPreviewable: z.boolean(),
    uploadedAt: z.iso.datetime(),
  })
  .meta({ id: 'StoredFile' });
export type StoredFile = z.infer<typeof StoredFileSchema>;

/** The files attached to one record, newest first. */
export const RecordFilesSchema = z
  .object({ files: z.array(StoredFileSchema) })
  .meta({ id: 'RecordFiles' });
export type RecordFiles = z.infer<typeof RecordFilesSchema>;
