import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { CAPTURE_SUGGESTION_QUEUE } from './capture-suggestion-queue.js';

/** Asking the worker for suggestions about a new Capture. */
@Injectable()
export class SuggestionRequests {
  constructor(private readonly jobs: JobQueue) {}

  /** Queues the work in the transaction that saves the Capture, so it is queued or the Capture is not saved. */
  async ask(
    transaction: DatabaseTransaction,
    workspaceId: string,
    captureId: string,
  ): Promise<void> {
    await this.jobs.sendWithin(transaction, CAPTURE_SUGGESTION_QUEUE, { workspaceId, captureId });
  }
}
