import { Injectable } from '@nestjs/common';
import type { StoredFile, UploadFileQuery } from '@omniva/schemas';
import { pipeline, type Readable } from 'node:stream';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { JobQueue } from '../platform/jobs/job-queue.js';
import { EncryptedFileStorage } from '../platform/storage/encrypted-file-storage.js';
import { RecordFileAttachments } from '../records/record-file-attachments.js';
import { FileSizeRequired } from './errors/file-size-required.js';
import { FileTooLarge } from './errors/file-too-large.js';
import { UploadIncomplete } from './errors/upload-incomplete.js';
import { ExactlyBytes } from './exactly-bytes.js';
import { fileSizeLimitBytes } from './file-size-limit.js';
import { newObjectKey } from './new-object-key.js';
import { FILE_SCAN_QUEUE, type FileScanJob } from './scan/file-scan-queue.js';
import { STORED_FILE_SELECT, toStoredFile } from './stored-file.js';

/** What the request said about the body it sends. */
export interface UploadBody {
  readonly stream: Readable;
  /** The `Content-Length` the request declared; undefined when it declared none. */
  readonly declaredBytes: number | undefined;
}

/** A member uploading a file into their workspace. */
@Injectable()
export class FileUploads {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly storage: EncryptedFileStorage,
    private readonly records: RecordFileAttachments,
    private readonly jobs: JobQueue,
    private readonly clock: Clock,
  ) {}

  /**
   * Stores the bytes, then saves the file as awaiting its scan with the scan job queued in the
   * same transaction, so a file is never left that no scan will ever pick up. It is not
   * available until the worker's scan lets it through.
   */
  async upload(
    access: WorkspaceAccess,
    query: UploadFileQuery,
    body: UploadBody,
  ): Promise<StoredFile> {
    const sizeBytes = checkedSize(body.declaredBytes);
    if (query.recordId !== undefined) await this.requireRecord(access, query.recordId);
    const objectKey = newObjectKey(access.workspaceId);
    await this.store(access.workspaceId, objectKey, body.stream, sizeBytes);
    try {
      return await this.save(access, query, { objectKey, sizeBytes });
    } catch (error) {
      // The bytes would be kept for a file nobody can reach.
      await this.storage.remove(objectKey).catch(() => undefined);
      throw error;
    }
  }

  private async requireRecord(access: WorkspaceAccess, recordId: string): Promise<void> {
    await this.database.$scopedTransaction(access, (transaction) =>
      this.records.requireRecord(transaction, access, recordId),
    );
  }

  private async store(
    workspaceId: string,
    objectKey: string,
    stream: Readable,
    sizeBytes: number,
  ): Promise<void> {
    const exactly = new ExactlyBytes(sizeBytes);
    // Unlike `pipe`, `pipeline` keeps every stream's error handled, so an uploader who goes away
    // part-way, or a body that stops once the storage has given up, fails this upload only and
    // never surfaces as an uncaught error that would stop the API. The storage sees the failure
    // through `exactly`, which `pipeline` destroys with it.
    pipeline(stream, exactly, ignoreHandledFailure);
    try {
      await this.storage.put(workspaceId, objectKey, exactly, sizeBytes);
    } catch (error) {
      await this.storage.remove(objectKey).catch(() => undefined);
      if (exactly.wasWrongSize) throw new UploadIncomplete('The upload was not the size it said.');
      throw error;
    }
  }

  private async save(
    access: WorkspaceAccess,
    query: UploadFileQuery,
    stored: { readonly objectKey: string; readonly sizeBytes: number },
  ): Promise<StoredFile> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const file = await transaction.storedFile.create({
        data: {
          workspaceId: access.workspaceId,
          recordId: query.recordId ?? null,
          uploadedBy: access.userId,
          name: query.name,
          mediaType: query.mediaType,
          sizeBytes: stored.sizeBytes,
          status: 'scanning',
          objectKey: stored.objectKey,
          uploadedAt: this.clock.now(),
        },
        select: STORED_FILE_SELECT,
      });
      if (query.recordId !== undefined) {
        await this.records.noteFileAttached(transaction, access, {
          recordId: query.recordId,
          fileId: file.id,
        });
      }
      const scan: FileScanJob = { workspaceId: access.workspaceId, fileId: file.id };
      await this.jobs.sendWithin(transaction, FILE_SCAN_QUEUE, scan);
      return toStoredFile(file);
    });
  }
}

/** The storage's own call reports a failed upload; `pipeline` only needs to be told to stop. */
function ignoreHandledFailure(): void {
  return undefined;
}

/** The declared size, if the plan allows it. */
function checkedSize(declaredBytes: number | undefined): number {
  if (declaredBytes === undefined) {
    throw new FileSizeRequired('The upload must say how many bytes it holds.');
  }
  if (declaredBytes > fileSizeLimitBytes()) throw new FileTooLarge('The file is too large.');
  return declaredBytes;
}
