import { z } from 'zod';
import { RecordIdSchema } from '../records/record-id.js';

const MAX_FILE_NAME_LENGTH = 255;
/** `type/subtype`, as in `application/pdf`; the file's own type, which the upload body is not. */
const MEDIA_TYPE_PATTERN = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/i;

/**
 * What an upload says about its body, which is the file's raw bytes: its name and type, and
 * the record to attach it to, if any.
 */
export const UploadFileQuerySchema = z.object({
  name: z.string().trim().min(1).max(MAX_FILE_NAME_LENGTH),
  mediaType: z.string().regex(MEDIA_TYPE_PATTERN),
  recordId: RecordIdSchema.optional(),
});
export type UploadFileQuery = z.infer<typeof UploadFileQuerySchema>;

/** Attaches an uploaded file to a record, in place of any record it was attached to. */
export const AttachFileRequestSchema = z
  .object({ recordId: RecordIdSchema })
  .meta({ id: 'AttachFileRequest' });
export type AttachFileRequest = z.infer<typeof AttachFileRequestSchema>;
