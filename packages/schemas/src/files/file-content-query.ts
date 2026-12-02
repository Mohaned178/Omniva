import { z } from 'zod';

/** `inline` shows a file in the page; `attachment` makes the browser save it. */
export const FILE_DISPOSITIONS = ['inline', 'attachment'] as const;
export type FileDisposition = (typeof FILE_DISPOSITIONS)[number];

/**
 * What a file link carries beside the file it names: how the file is presented, until when the
 * link works (seconds since the epoch) and the API's signature over both. Only the API makes
 * these, in the links it gives out.
 */
export const FileContentQuerySchema = z.object({
  disposition: z.enum(FILE_DISPOSITIONS),
  expires: z.coerce.number().int().positive(),
  signature: z.string().min(1).max(128),
});
export type FileContentQuery = z.infer<typeof FileContentQuerySchema>;
