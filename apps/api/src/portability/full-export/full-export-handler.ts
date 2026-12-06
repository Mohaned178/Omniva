import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { FullExportJobRunner } from './full-export-job.js';
import {
  FULL_EXPORT_QUEUE,
  FullExportJobSchema,
  declareFullExportQueue,
} from './full-export-queue.js';

const POLLING_INTERVAL_SECONDS = 1;

/** Worker side: makes each queued export. */
@Injectable()
export class FullExportHandler implements OnApplicationBootstrap {
  constructor(
    private readonly jobs: JobQueue,
    private readonly runner: FullExportJobRunner,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareFullExportQueue(this.jobs);
    await this.jobs.work(
      FULL_EXPORT_QUEUE,
      { pollingIntervalSeconds: POLLING_INTERVAL_SECONDS },
      async (data) => {
        await this.runner.run(FullExportJobSchema.parse(data));
      },
    );
  }
}
