import { z } from 'zod';
import type { JobQueue, QueuePolicy } from '../../platform/jobs/job-queue.js';

export const CAPTURE_SUGGESTION_QUEUE = 'capture.suggest';

export const CaptureSuggestionJobSchema = z.object({
  workspaceId: z.uuid(),
  captureId: z.uuid(),
});
export type CaptureSuggestionJob = z.infer<typeof CaptureSuggestionJobSchema>;

const CAPTURE_SUGGESTION_RETRY_LIMIT = 5;
const CAPTURE_SUGGESTION_EXPIRY_SECONDS = 5 * 60;
const CAPTURE_SUGGESTION_RETENTION_SECONDS = 60 * 60;

const CAPTURE_SUGGESTION_POLICY: QueuePolicy = {
  retryLimit: CAPTURE_SUGGESTION_RETRY_LIMIT,
  expireInSeconds: CAPTURE_SUGGESTION_EXPIRY_SECONDS,
  retentionSeconds: CAPTURE_SUGGESTION_RETENTION_SECONDS,
};

/** Both processes call this at start-up, since either may start first. */
export async function declareCaptureSuggestionQueue(jobs: JobQueue): Promise<void> {
  await jobs.declareQueue(CAPTURE_SUGGESTION_QUEUE, CAPTURE_SUGGESTION_POLICY);
}
