import { Injectable } from '@nestjs/common';
import type { StoredFile } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { STORED_FILE_SELECT, toStoredFile } from './stored-file.js';

/**
 * Files' interface for Search: the files attached to each of several records, inside the
 * caller's scoped transaction, so a result can show what is attached to it.
 */
@Injectable()
export class AttachedFiles {
  /** The files attached to each record, newest first. */
  async ofRecords(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordIds: readonly string[],
  ): Promise<ReadonlyMap<string, readonly StoredFile[]>> {
    const files = await transaction.storedFile.findMany({
      where: { workspaceId, recordId: { in: [...recordIds] } },
      orderBy: [{ uploadedAt: 'desc' }, { id: 'asc' }],
      select: STORED_FILE_SELECT,
    });
    const byRecord = new Map<string, StoredFile[]>();
    for (const file of files) {
      if (file.recordId === null) continue;
      byRecord.set(file.recordId, [...(byRecord.get(file.recordId) ?? []), toStoredFile(file)]);
    }
    return byRecord;
  }
}
