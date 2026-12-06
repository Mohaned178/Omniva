import { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { JobQueue } from '../platform/jobs/job-queue.js';
import { EncryptedFileStorage } from '../platform/storage/encrypted-file-storage.js';
import { fileSizeLimitBytes } from './file-size-limit.js';
import { newObjectKey } from './new-object-key.js';
import { FILE_SCAN_QUEUE, type FileScanJob } from './scan/file-scan-queue.js';

const MAX_FILE_NAME_LENGTH = 255;
const NAMELESS_ATTACHMENT = 'attachment';
const UNKNOWN_MEDIA_TYPE = 'application/octet-stream';

/** A file that arrived with an email, as the provider handed it over. */
export interface EmailAttachment {
  readonly name: string;
  readonly mediaType: string;
  readonly content: Buffer;
}

/** An attachment whose bytes are in storage and which no file row refers to yet. */
export interface StoredEmailAttachment {
  readonly objectKey: string;
  readonly name: string;
  readonly mediaType: string;
  readonly sizeBytes: number;
}

/**
 * Files' interface for Capture & Ingestion's email intake: bytes that arrive with a forwarded
 * email become files waiting in a Capture, scanned before they can be used like any upload
 * (spec D5). Storing comes first and the rows follow in the caller's transaction, so a failed
 * transaction leaves only bytes, which `discard` removes.
 */
@Injectable()
export class InboundFiles {
  constructor(
    private readonly storage: EncryptedFileStorage,
    private readonly jobs: JobQueue,
    private readonly clock: Clock,
  ) {}

  /** Whether the plan lets a file this big in. */
  isAllowedSize(sizeBytes: number): boolean {
    return sizeBytes <= fileSizeLimitBytes();
  }

  /** Puts the bytes, encrypted, in storage under a random key, apart from the database. */
  async store(workspaceId: string, attachment: EmailAttachment): Promise<StoredEmailAttachment> {
    const objectKey = newObjectKey(workspaceId);
    const sizeBytes = attachment.content.length;
    await this.storage.put(workspaceId, objectKey, Readable.from(attachment.content), sizeBytes);
    return {
      objectKey,
      sizeBytes,
      name: attachment.name.trim().slice(0, MAX_FILE_NAME_LENGTH) || NAMELESS_ATTACHMENT,
      mediaType: attachment.mediaType || UNKNOWN_MEDIA_TYPE,
    };
  }

  /**
   * Saves the stored attachments as files awaiting their scan, waiting in the Capture, with
   * each scan job queued in the same transaction so none is left that no scan will pick up.
   */
  async hold(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    captureId: string,
    attachments: readonly StoredEmailAttachment[],
  ): Promise<void> {
    for (const attachment of attachments) {
      const file = await transaction.storedFile.create({
        data: {
          workspaceId: access.workspaceId,
          captureId,
          uploadedBy: access.userId,
          name: attachment.name,
          mediaType: attachment.mediaType,
          sizeBytes: attachment.sizeBytes,
          status: 'scanning',
          objectKey: attachment.objectKey,
          uploadedAt: this.clock.now(),
        },
        select: { id: true },
      });
      const scan: FileScanJob = { workspaceId: access.workspaceId, fileId: file.id };
      await this.jobs.sendWithin(transaction, FILE_SCAN_QUEUE, scan);
    }
  }

  /** Removes bytes no file refers to, as when the Capture could not be saved. */
  async discard(attachments: readonly StoredEmailAttachment[]): Promise<void> {
    await Promise.all(
      attachments.map(({ objectKey }) => this.storage.remove(objectKey).catch(() => undefined)),
    );
  }
}
