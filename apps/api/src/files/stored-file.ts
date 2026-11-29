import { PreviewTypeSchema, type StoredFile } from '@omniva/schemas';
import type { Prisma } from '../generated/prisma/client.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { FileNotFound } from './errors/file-not-found.js';

/** The columns a file is shown from. */
export const STORED_FILE_SELECT = {
  id: true,
  recordId: true,
  name: true,
  mediaType: true,
  previewType: true,
  sizeBytes: true,
  status: true,
  objectKey: true,
  uploadedAt: true,
} as const satisfies Prisma.StoredFileSelect;

export type StoredFileRow = Prisma.StoredFileGetPayload<{ select: typeof STORED_FILE_SELECT }>;

/**
 * The file with this id in the access's workspace, inside the caller's scoped transaction.
 * The query names the workspace itself as well as relying on row-level security (ADR 0009).
 */
export async function storedFileOf(
  transaction: DatabaseTransaction,
  access: Pick<WorkspaceAccess, 'workspaceId'>,
  fileId: string,
): Promise<StoredFileRow> {
  const file = await transaction.storedFile.findFirst({
    where: { id: fileId, workspaceId: access.workspaceId },
    select: STORED_FILE_SELECT,
  });
  if (!file) throw new FileNotFound('No such file.');
  return file;
}

/** A stored file as the API shows it, which never says where its bytes are kept. */
export function toStoredFile(file: StoredFileRow): StoredFile {
  return {
    id: file.id,
    recordId: file.recordId,
    name: file.name,
    mediaType: file.mediaType,
    sizeBytes: file.sizeBytes,
    status: file.status,
    previewType: PreviewTypeSchema.nullable().parse(file.previewType),
    uploadedAt: file.uploadedAt.toISOString(),
  };
}
