import { Injectable } from '@nestjs/common';
import type { StoredFile } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordFileAttachments } from '../records/record-file-attachments.js';
import { FileAlreadyInUse } from './errors/file-already-in-use.js';
import { FileNotFound } from './errors/file-not-found.js';
import { STORED_FILE_SELECT, toStoredFile } from './stored-file.js';

/**
 * Files' interface for Capture & Ingestion: files waiting in a Capture, and where they go
 * once it is sorted, inside the caller's scoped transaction.
 */
@Injectable()
export class CaptureFiles {
  constructor(private readonly records: RecordFileAttachments) {}

  /**
   * Puts the uploaded files in the Capture. A file attached to a record, or already waiting in
   * a Capture, is refused, so a file is in one place only.
   */
  async hold(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    captureId: string,
    fileIds: readonly string[],
  ): Promise<void> {
    if (fileIds.length === 0) return;
    const files = await transaction.storedFile.findMany({
      where: { workspaceId: access.workspaceId, id: { in: [...fileIds] } },
      select: { id: true, recordId: true, captureId: true },
    });
    if (files.length !== new Set(fileIds).size) throw new FileNotFound('No such file.');
    if (files.some(({ recordId, captureId: held }) => recordId !== null || held !== null)) {
      throw new FileAlreadyInUse('A file is already attached to a record or waiting in a capture.');
    }
    await transaction.storedFile.updateMany({
      where: { workspaceId: access.workspaceId, id: { in: [...fileIds] } },
      data: { captureId },
    });
  }

  /** Moves the files waiting in one Capture into another, as when a duplicate is merged away. */
  async moveHeld(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    fromCaptureId: string,
    toCaptureId: string,
  ): Promise<void> {
    await transaction.storedFile.updateMany({
      where: { workspaceId: access.workspaceId, captureId: fromCaptureId },
      data: { captureId: toCaptureId },
    });
  }

  /** The files waiting in each of the Captures, oldest first. */
  async heldBy(
    transaction: DatabaseTransaction,
    workspaceId: string,
    captureIds: readonly string[],
  ): Promise<ReadonlyMap<string, readonly StoredFile[]>> {
    const files = await transaction.storedFile.findMany({
      where: { workspaceId, captureId: { in: [...captureIds] } },
      orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
      select: { ...STORED_FILE_SELECT, captureId: true },
    });
    const byCapture = new Map<string, StoredFile[]>();
    for (const { captureId, ...file } of files) {
      if (captureId === null) continue;
      byCapture.set(captureId, [...(byCapture.get(captureId) ?? []), toStoredFile(file)]);
    }
    return byCapture;
  }

  /** Attaches the Capture's files to the record it was sorted into, noting each on its timeline. */
  async attachToRecord(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    captureId: string,
    recordId: string,
  ): Promise<void> {
    const files = await transaction.storedFile.findMany({
      where: { workspaceId: access.workspaceId, captureId },
      orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    for (const { id } of files) {
      await this.records.noteFileAttached(transaction, access, { recordId, fileId: id });
      await transaction.storedFile.update({ where: { id }, data: { recordId, captureId: null } });
    }
  }
}
