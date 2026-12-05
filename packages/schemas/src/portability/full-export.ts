import { z } from 'zod';
import { ReauthenticationSchema } from '../identity/sign-in-security.js';

export const FullExportIdSchema = z.uuid().meta({ id: 'FullExportId' });

/** Where a full export stands: being prepared, ready to download, or past its time or failed. */
export const FullExportStatusSchema = z
  .enum(['preparing', 'ready', 'failed', 'expired'])
  .meta({ id: 'FullExportStatus' });
export type FullExportStatus = z.infer<typeof FullExportStatusSchema>;

/** A full export (GLOSSARY.md): the ZIP of everything, prepared in the background (spec L137). */
export const FullExportSchema = z
  .object({
    id: FullExportIdSchema,
    status: FullExportStatusSchema,
    requestedAt: z.iso.datetime(),
    /** Until when the ZIP can be downloaded; null until it is ready. */
    expiresAt: z.iso.datetime().nullable(),
    sizeBytes: z.int().min(0).nullable(),
  })
  .meta({ id: 'FullExport' });
export type FullExport = z.infer<typeof FullExportSchema>;

export const FullExportListSchema = z
  .object({ exports: z.array(FullExportSchema) })
  .meta({ id: 'FullExportList' });
export type FullExportList = z.infer<typeof FullExportListSchema>;

/** Asking for a full export takes Re-authentication (spec A14). */
export const RequestFullExportSchema = ReauthenticationSchema.meta({ id: 'RequestFullExport' });
export type RequestFullExport = z.infer<typeof RequestFullExportSchema>;

/** The query of a download link: when it stops working, and its signature. */
export const FullExportContentQuerySchema = z.object({
  expires: z.coerce.number().int().positive(),
  signature: z.string().min(1).max(128),
});
export type FullExportContentQuery = z.infer<typeof FullExportContentQuerySchema>;
