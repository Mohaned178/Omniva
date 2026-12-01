import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import {
  CAPTURE_SUGGESTION_QUEUE,
  CaptureSuggestionJobSchema,
  declareCaptureSuggestionQueue,
} from './capture-suggestion-queue.js';
import { CaptureSuggestions } from './capture-suggestions.js';

const POLLING_INTERVAL_SECONDS = 1;

/** Worker side: works out the suggestions for each queued Capture. */
@Injectable()
export class CaptureSuggestionHandler implements OnApplicationBootstrap {
  constructor(
    private readonly jobs: JobQueue,
    private readonly suggestions: CaptureSuggestions,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareCaptureSuggestionQueue(this.jobs);
    await this.jobs.work(
      CAPTURE_SUGGESTION_QUEUE,
      { pollingIntervalSeconds: POLLING_INTERVAL_SECONDS },
      async (data) => {
        await this.suggestions.compute(CaptureSuggestionJobSchema.parse(data));
      },
    );
  }
}
