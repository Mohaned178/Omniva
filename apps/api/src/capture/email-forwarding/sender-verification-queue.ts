import { z } from 'zod';
import type { JobQueue, QueuePolicy } from '../../platform/jobs/job-queue.js';

export const SENDER_VERIFICATION_QUEUE = 'capture.sender-verification-email';

export const SenderVerificationJobSchema = z.object({
  to: z.email(),
  verificationUrl: z.url(),
});
export type SenderVerificationJob = z.infer<typeof SenderVerificationJobSchema>;

/** A mail provider can be briefly unavailable; a few retries ride that out. */
const SENDER_VERIFICATION_RETRY_LIMIT = 5;
const SENDER_VERIFICATION_EXPIRY_SECONDS = 15 * 60;
/** The job holds a verification link, so it is deleted soon after it is sent. */
const SENDER_VERIFICATION_RETENTION_SECONDS = 60 * 60;

const SENDER_VERIFICATION_POLICY: QueuePolicy = {
  retryLimit: SENDER_VERIFICATION_RETRY_LIMIT,
  expireInSeconds: SENDER_VERIFICATION_EXPIRY_SECONDS,
  retentionSeconds: SENDER_VERIFICATION_RETENTION_SECONDS,
};

/** Both processes call this at start-up, since either may start first. */
export async function declareSenderVerificationQueue(jobs: JobQueue): Promise<void> {
  await jobs.declareQueue(SENDER_VERIFICATION_QUEUE, SENDER_VERIFICATION_POLICY);
}
