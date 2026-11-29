import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { FILE_SCAN_QUEUE, FileScanJobSchema, declareFileScanQueue } from './file-scan-queue.js';
import { FileScans } from './file-scans.js';

const POLLING_INTERVAL_SECONDS = 1;

/** Worker side: scans each queued file. */
@Injectable()
export class FileScanHandler implements OnApplicationBootstrap {
  constructor(
    private readonly jobs: JobQueue,
    private readonly scans: FileScans,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareFileScanQueue(this.jobs);
    await this.jobs.work(
      FILE_SCAN_QUEUE,
      { pollingIntervalSeconds: POLLING_INTERVAL_SECONDS },
      async (data) => {
        await this.scans.scan(FileScanJobSchema.parse(data));
      },
    );
  }
}
