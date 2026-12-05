import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { FileStorage } from '../../platform/storage/file-storage.js';
import { workspaceObjectPrefix } from '../workspace-object-prefix.js';
import {
  FILE_REMOVAL_QUEUE,
  FileRemovalJobSchema,
  declareFileRemovalQueue,
  type FileRemovalJob,
} from './file-removal-queue.js';

const POLLING_INTERVAL_SECONDS = 1;

/**
 * Worker side: takes queued bytes out of object storage. Removing what is already gone is not
 * an error, so a job delivered twice removes nothing twice (CODING_STANDARDS §8).
 */
@Injectable()
export class FileRemovalHandler implements OnApplicationBootstrap {
  constructor(
    private readonly jobs: JobQueue,
    private readonly storage: FileStorage,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareFileRemovalQueue(this.jobs);
    await this.jobs.work(
      FILE_REMOVAL_QUEUE,
      { pollingIntervalSeconds: POLLING_INTERVAL_SECONDS },
      async (data) => {
        await this.remove(FileRemovalJobSchema.parse(data));
      },
    );
  }

  private async remove(job: FileRemovalJob): Promise<void> {
    switch (job.of) {
      case 'objects':
        for (const objectKey of job.objectKeys) await this.storage.remove(objectKey);
        return;
      case 'workspace':
        await this.storage.removeAllUnder(workspaceObjectPrefix(job.workspaceId));
        return;
      default: {
        const unknown: never = job;
        throw new Error(`Unknown file removal: ${JSON.stringify(unknown)}`);
      }
    }
  }
}
