import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** A file a Full export takes along. */
export interface ExportedFileRow {
  readonly id: string;
  readonly name: string;
  readonly mediaType: string;
  readonly sizeBytes: number;
  readonly uploadedAt: Date;
  readonly recordId: string | null;
  readonly captureId: string | null;
  /** Where its bytes are kept; read through the encrypted storage. */
  readonly objectKey: string;
}

/**
 * Files' interface for the Full export: the workspace's files that can be opened, inside the
 * caller's scoped transaction. A file still being scanned, or found infected, is left out.
 */
@Injectable()
export class ExportedFiles {
  async availableIn(
    transaction: DatabaseTransaction,
    workspaceId: string,
  ): Promise<readonly ExportedFileRow[]> {
    return transaction.storedFile.findMany({
      where: { workspaceId, status: 'available' },
      orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        name: true,
        mediaType: true,
        sizeBytes: true,
        uploadedAt: true,
        recordId: true,
        captureId: true,
        objectKey: true,
      },
    });
  }
}
