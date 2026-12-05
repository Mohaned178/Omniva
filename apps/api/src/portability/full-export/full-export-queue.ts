import { z } from 'zod';
import type { JobQueue, QueuePolicy } from '../../platform/jobs/job-queue.js';

export const FULL_EXPORT_QUEUE = 'portability.full-export';

/** The job names the export by id only; its content is read when the job runs. */
export const FullExportJobSchema = z.object({
  workspaceId: z.uuid(),
  exportId: z.uuid(),
});
export type FullExportJob = z.infer<typeof FullExportJobSchema>;

const FULL_EXPORT_RETRY_LIMIT = 5;
/** Reading every file and zipping them can take a while. */
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_DAY = 24 * 60 * SECONDS_PER_MINUTE;
const FULL_EXPORT_EXPIRY_SECONDS = 20 * SECONDS_PER_MINUTE;
const FULL_EXPORT_RETENTION_SECONDS = SECONDS_PER_DAY;

const FULL_EXPORT_POLICY: QueuePolicy = {
  retryLimit: FULL_EXPORT_RETRY_LIMIT,
  expireInSeconds: FULL_EXPORT_EXPIRY_SECONDS,
  retentionSeconds: FULL_EXPORT_RETENTION_SECONDS,
};

/** Both processes call this at start-up, since either may start first. */
export async function declareFullExportQueue(jobs: JobQueue): Promise<void> {
  await jobs.declareQueue(FULL_EXPORT_QUEUE, FULL_EXPORT_POLICY);
}
