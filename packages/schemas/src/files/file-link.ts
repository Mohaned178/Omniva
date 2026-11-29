import { z } from 'zod';

/** A link that reaches one file's bytes straight from storage, for a short time only. */
export const FileLinkSchema = z
  .object({
    url: z.url(),
    /** How long the link works from the moment it is given. */
    expiresInSeconds: z.number().int().positive(),
  })
  .meta({ id: 'FileLink' });
export type FileLink = z.infer<typeof FileLinkSchema>;
