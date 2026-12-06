import type { Prisma } from '../../generated/prisma/client.js';

/** The columns a full export is shown and served from. */
export const FULL_EXPORT_SELECT = {
  id: true,
  status: true,
  requestedAt: true,
  readyAt: true,
  expiresAt: true,
  objectKey: true,
  sizeBytes: true,
  removedAt: true,
} as const satisfies Prisma.FullExportSelect;

export type StoredFullExport = Prisma.FullExportGetPayload<{
  select: typeof FULL_EXPORT_SELECT;
}>;
