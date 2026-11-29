import { z } from 'zod';
import type { JobQueue, QueuePolicy } from '../../platform/jobs/job-queue.js';

export const FILE_SCAN_QUEUE = 'files.scan';

export const FileScanJobSchema = z.object({
  workspaceId: z.uuid(),
  fileId: z.uuid(),
});
export type FileScanJob = z.infer<typeof FileScanJobSchema>;

/** ClamAV can be briefly unavailable, such as while it reloads its signatures. */
const FILE_SCAN_RETRY_LIMIT = 10;
/** A scan streams the whole file, so it may take a while. */
const FILE_SCAN_EXPIRY_SECONDS = 15 * 60;
const FILE_SCAN_RETENTION_SECONDS = 24 * 60 * 60;

const FILE_SCAN_POLICY: QueuePolicy = {
  retryLimit: FILE_SCAN_RETRY_LIMIT,
  expireInSeconds: FILE_SCAN_EXPIRY_SECONDS,
  retentionSeconds: FILE_SCAN_RETENTION_SECONDS,
};

/** Both processes call this at start-up, since either may start first. */
export async function declareFileScanQueue(jobs: JobQueue): Promise<void> {
  await jobs.declareQueue(FILE_SCAN_QUEUE, FILE_SCAN_POLICY);
}
