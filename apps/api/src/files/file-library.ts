import { Injectable } from '@nestjs/common';
import type { FileLink, RecordFiles, StoredFile } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { FileStorage } from '../platform/storage/file-storage.js';
import { RecordFileAttachments } from '../records/record-file-attachments.js';
import { FileNotAvailable } from './errors/file-not-available.js';
import { FileNotPreviewable } from './errors/file-not-previewable.js';
import {
  STORED_FILE_SELECT,
  storedFileOf,
  toStoredFile,
  type StoredFileRow,
} from './stored-file.js';

/**
 * How long a signed link works. Short, so a link that leaks (in history, a screenshot or a
 * forwarded message) soon stops opening the file; the web app asks for a fresh one each time.
 */
export const SIGNED_LINK_LIFE_SECONDS = 300;

/** A member finding, previewing and downloading their workspace's files. */
@Injectable()
export class FileLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly storage: FileStorage,
    private readonly records: RecordFileAttachments,
  ) {}

  async get(access: WorkspaceAccess, fileId: string): Promise<StoredFile> {
    const file = await this.database.$scopedTransaction(access, (transaction) =>
      storedFileOf(transaction, access, fileId),
    );
    return toStoredFile(file);
  }

  /** The files attached to the record, newest first. */
  async attachedTo(access: WorkspaceAccess, recordId: string): Promise<RecordFiles> {
    const files = await this.database.$scopedTransaction(access, async (transaction) => {
      await this.records.requireRecord(transaction, access, recordId);
      return transaction.storedFile.findMany({
        where: { workspaceId: access.workspaceId, recordId },
        orderBy: [{ uploadedAt: 'desc' }, { id: 'asc' }],
        select: STORED_FILE_SELECT,
      });
    });
    return { files: files.map(toStoredFile) };
  }

  /** A link that saves the file, once the scan has let it through. */
  async downloadLink(access: WorkspaceAccess, fileId: string): Promise<FileLink> {
    const file = await this.availableFile(access, fileId);
    return this.linkTo(file, { disposition: 'attachment', mediaType: file.mediaType });
  }

  /** A link that shows an image or PDF in the page. */
  async previewLink(access: WorkspaceAccess, fileId: string): Promise<FileLink> {
    const file = await this.availableFile(access, fileId);
    if (file.previewType === null) throw new FileNotPreviewable('This file has no preview.');
    return this.linkTo(file, { disposition: 'inline', mediaType: file.previewType });
  }

  private async availableFile(access: WorkspaceAccess, fileId: string): Promise<StoredFileRow> {
    const file = await this.database.$scopedTransaction(access, (transaction) =>
      storedFileOf(transaction, access, fileId),
    );
    if (file.status !== 'available') throw new FileNotAvailable('The file cannot be opened.');
    return file;
  }

  private async linkTo(
    file: StoredFileRow,
    presentation: { readonly disposition: 'inline' | 'attachment'; readonly mediaType: string },
  ): Promise<FileLink> {
    const url = await this.storage.signedLink(file.objectKey, {
      ...presentation,
      fileName: file.name,
      expiresInSeconds: SIGNED_LINK_LIFE_SECONDS,
    });
    return { url, expiresInSeconds: SIGNED_LINK_LIFE_SECONDS };
  }
}
