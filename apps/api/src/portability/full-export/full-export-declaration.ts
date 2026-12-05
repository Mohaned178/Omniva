import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { declareFullExportQueue } from './full-export-queue.js';

/** API side: makes sure the export queue exists before the first request queues a job on it. */
@Injectable()
export class FullExportDeclaration implements OnApplicationBootstrap {
  constructor(private readonly jobs: JobQueue) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareFullExportQueue(this.jobs);
  }
}
