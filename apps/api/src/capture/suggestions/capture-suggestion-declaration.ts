import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { declareCaptureSuggestionQueue } from './capture-suggestion-queue.js';

/** API side: makes sure the suggestion queue exists before the first Capture queues a job on it. */
@Injectable()
export class CaptureSuggestionDeclaration implements OnApplicationBootstrap {
  constructor(private readonly jobs: JobQueue) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareCaptureSuggestionQueue(this.jobs);
  }
}
