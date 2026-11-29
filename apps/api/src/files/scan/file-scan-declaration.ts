import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { declareFileScanQueue } from './file-scan-queue.js';

/** API side: makes sure the scan queue exists before the first upload queues a job on it. */
@Injectable()
export class FileScanDeclaration implements OnApplicationBootstrap {
  constructor(private readonly jobs: JobQueue) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareFileScanQueue(this.jobs);
  }
}
