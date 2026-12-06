import { z } from 'zod';
import type { JobQueue, QueuePolicy } from '../../platform/jobs/job-queue.js';

export const FILE_REMOVAL_QUEUE = 'files.removal';

/**
 * Bytes to take out of object storage once what they belonged to is deleted: a record's stored
 * files, by their keys, or everything a workspace kept there. Keys are random and say nothing.
 */
export const FileRemovalJobSchema = z.discriminatedUnion('of', [
  z.object({ of: z.literal('objects'), objectKeys: z.array(z.string()).min(1) }),
  z.object({ of: z.literal('workspace'), workspaceId: z.uuid() }),
]);
export type FileRemovalJob = z.infer<typeof FileRemovalJobSchema>;

/** Object storage can be briefly unreachable; removal must happen, so it keeps trying. */
const FILE_REMOVAL_RETRY_LIMIT = 20;
/** A whole workspace's objects are listed and removed a page at a time. */
const FILE_REMOVAL_EXPIRY_SECONDS = 15 * 60;
const FILE_REMOVAL_RETENTION_SECONDS = 24 * 60 * 60;

const FILE_REMOVAL_POLICY: QueuePolicy = {
  retryLimit: FILE_REMOVAL_RETRY_LIMIT,
  expireInSeconds: FILE_REMOVAL_EXPIRY_SECONDS,
  retentionSeconds: FILE_REMOVAL_RETENTION_SECONDS,
};

/** Both processes call this at start-up, since either may start first. */
export async function declareFileRemovalQueue(jobs: JobQueue): Promise<void> {
  await jobs.declareQueue(FILE_REMOVAL_QUEUE, FILE_REMOVAL_POLICY);
}
