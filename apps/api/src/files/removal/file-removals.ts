import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { FILE_REMOVAL_QUEUE, declareFileRemovalQueue } from './file-removal-queue.js';

/**
 * API side: queues stored bytes for removal inside the transaction that deletes what they
 * belonged to, so they are removed once it commits and never if it does not (ADR 0015). The
 * worker removes them (FileRemovalHandler); the rows saying what the files were go with the
 * record or workspace in the database.
 */
@Injectable()
export class FileRemovals implements OnApplicationBootstrap {
  constructor(private readonly jobs: JobQueue) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareFileRemovalQueue(this.jobs);
  }

  /** Queues the bytes of every file attached to the record, as its Deletion begins. */
  async removeFilesOfRecordIn(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<void> {
    const files = await transaction.storedFile.findMany({
      where: { workspaceId, recordId },
      select: { objectKey: true },
    });
    if (files.length === 0) return;
    await this.jobs.sendWithin(transaction, FILE_REMOVAL_QUEUE, {
      of: 'objects',
      objectKeys: files.map(({ objectKey }) => objectKey),
    });
  }

  /** Queues everything the workspace keeps in object storage, files and exports alike. */
  async removeEverythingOfWorkspaceIn(
    transaction: DatabaseTransaction,
    workspaceId: string,
  ): Promise<void> {
    await this.jobs.sendWithin(transaction, FILE_REMOVAL_QUEUE, { of: 'workspace', workspaceId });
  }
}
