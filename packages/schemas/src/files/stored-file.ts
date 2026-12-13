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

export const PreviewTypeSchema = z.enum([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
]);
export type PreviewType = z.infer<typeof PreviewTypeSchema>;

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
    /**
     * The kind of preview the file can be shown as, found in its bytes by the scan rather than
     * taken from the uploader's word; null when it has none. Only an available file has one.
     */
    previewType: PreviewTypeSchema.nullable(),
    uploadedAt: z.iso.datetime(),
  })
  .meta({ id: 'StoredFile' });
export type StoredFile = z.infer<typeof StoredFileSchema>;

/** The preview types that are pictures: a PDF has a preview but is no header picture. */
const IMAGE_PREVIEW_PREFIX = 'image/';

/**
 * Whether the file can be a record's Cover photo (GLOSSARY.md): it has passed its scan and is an
 * image by what the scan found in its bytes. Whether it is attached to the record is the
 * caller's to check.
 */
export function canBeCoverPhoto(file: {
  readonly status: string;
  readonly previewType: string | null;
}): boolean {
  return file.status === 'available' && file.previewType?.startsWith(IMAGE_PREVIEW_PREFIX) === true;
}

/** The files attached to one record, newest first. */
export const RecordFilesSchema = z
  .object({ files: z.array(StoredFileSchema) })
  .meta({ id: 'RecordFiles' });
export type RecordFiles = z.infer<typeof RecordFilesSchema>;
