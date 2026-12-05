import type { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import type {
  FileContentQuery,
  FileDisposition,
  FileLink,
  RecordFiles,
  StoredFile,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { EncryptedFileStorage } from '../platform/storage/encrypted-file-storage.js';
import { RecordFileAttachments } from '../records/record-file-attachments.js';
import { FileNotAvailable } from './errors/file-not-available.js';
import { FileNotPreviewable } from './errors/file-not-previewable.js';
import { FileLinks } from './file-links.js';
import {
  STORED_FILE_SELECT,
  storedFileOf,
  toStoredFile,
  type StoredFileRow,
} from './stored-file.js';

/** A file's bytes in the clear, and how the browser is to present them. */
export interface FileContent {
  readonly bytes: Readable;
  readonly sizeBytes: number;
  readonly mediaType: string;
  readonly fileName: string;
  readonly disposition: FileDisposition;
}

/** A member finding, previewing and downloading their workspace's files. */
@Injectable()
export class FileLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly storage: EncryptedFileStorage,
    private readonly records: RecordFileAttachments,
    private readonly links: FileLinks,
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
    return this.linkTo(access, fileId, 'attachment');
  }

  /** A link that shows an image or PDF in the page. */
  async previewLink(access: WorkspaceAccess, fileId: string): Promise<FileLink> {
    return this.linkTo(access, fileId, 'inline');
  }

  /**
   * The file's bytes, decrypted, through a link `downloadLink` or `previewLink` gave. Shown in
   * the page only as the image or PDF its bytes were found to be, never as the type the
   * uploader claimed.
   */
  async content(
    access: WorkspaceAccess,
    fileId: string,
    query: FileContentQuery,
  ): Promise<FileContent> {
    this.links.assertValid({ workspaceId: access.workspaceId, fileId }, query);
    const { file, mediaType } = await this.presentable(access, fileId, query.disposition);
    return {
      bytes: await this.storage.read(access.workspaceId, file.objectKey),
      sizeBytes: file.sizeBytes,
      mediaType,
      fileName: file.name,
      disposition: query.disposition,
    };
  }

  private async linkTo(
    access: WorkspaceAccess,
    fileId: string,
    disposition: FileDisposition,
  ): Promise<FileLink> {
    const { file } = await this.presentable(access, fileId, disposition);
    return this.links.linkTo({ workspaceId: access.workspaceId, fileId: file.id, disposition });
  }

  /**
   * The file, if the scan let it through, with the type it is presented as: in the page, the
   * previewable type found in its bytes, which a file without one does not have.
   */
  private async presentable(
    access: WorkspaceAccess,
    fileId: string,
    disposition: FileDisposition,
  ): Promise<{ readonly file: StoredFileRow; readonly mediaType: string }> {
    const file = await this.database.$scopedTransaction(access, (transaction) =>
      storedFileOf(transaction, access, fileId),
    );
    if (file.status !== 'available') throw new FileNotAvailable('The file cannot be opened.');
    if (disposition === 'attachment') return { file, mediaType: file.mediaType };
    if (file.previewType === null) throw new FileNotPreviewable('This file has no preview.');
    return { file, mediaType: file.previewType };
  }
}
