import { Injectable } from '@nestjs/common';
import type { StoredFile } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { RecordFileAttachments } from '../records/record-file-attachments.js';
import { STORED_FILE_SELECT, storedFileOf, toStoredFile } from './stored-file.js';

/** A member attaching an uploaded file to a record. */
@Injectable()
export class FileAttachments {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly records: RecordFileAttachments,
  ) {}

  /**
   * Attaches the file to the record in place of any it was attached to, and notes it on the
   * record's timeline in the same transaction; the record it leaves loses it as its Cover photo.
   * Attaching it where it already is changes nothing.
   */
  async attach(access: WorkspaceAccess, fileId: string, recordId: string): Promise<StoredFile> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const file = await storedFileOf(transaction, access, fileId);
      if (file.recordId === recordId) return toStoredFile(file);
      await this.records.noteFileAttached(transaction, access, { recordId, fileId });
      const attached = await transaction.storedFile.update({
        where: { id: fileId },
        data: { recordId, captureId: null },
        select: STORED_FILE_SELECT,
      });
      // A file that was a record's Cover photo is no longer that record's to show.
      if (file.recordId !== null) {
        await this.records.clearCoverPhotoIf(transaction, access, {
          recordId: file.recordId,
          fileId,
        });
      }
      return toStoredFile(attached);
    });
  }
}
