import { SecurityEventKindSchema } from '@omniva/schemas';
import { z } from 'zod';
import type { JobQueue, QueuePolicy } from '../../platform/jobs/job-queue.js';

export const SECURITY_EMAIL_QUEUE = 'identity.security-email';

/** Events that are announced by email; signing out one's own Devices is not. */
export const NotifiedEventSchema = SecurityEventKindSchema.exclude([
  'device-signed-out',
  'other-devices-signed-out',
]);
export type NotifiedEvent = z.infer<typeof NotifiedEventSchema>;

/** What Omniva emails a user about their sign-in: a link to act on, or a security notice. */
export const SecurityEmailSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('password-reset-link'), token: z.string() }),
  z.object({ kind: z.literal('email-change-link'), token: z.string() }),
  z.object({ kind: z.literal('second-factor-reset-link'), token: z.string() }),
  z.object({
    kind: z.literal('security-notice'),
    event: NotifiedEventSchema,
    device: z.string().nullable(),
    occurredAt: z.iso.datetime(),
    /** A Second-factor reset that started: when it completes, and the link that cancels it. */
    secondFactorReset: z
      .object({ completesAt: z.iso.datetime(), cancellationToken: z.string() })
      .optional(),
    /** A password reset: whether the user's Devices were signed out. Absent in older jobs. */
    devicesSignedOut: z.boolean().optional(),
  }),
]);
export type SecurityEmail = z.infer<typeof SecurityEmailSchema>;
export type SecurityNotice = Extract<SecurityEmail, { kind: 'security-notice' }>;

export const SecurityEmailJobSchema = z.object({
  /** Names the one email, so every attempt to send it carries the same Message-ID. */
  id: z.uuid(),
  to: z.email(),
  email: SecurityEmailSchema,
});
export type SecurityEmailJob = z.infer<typeof SecurityEmailJobSchema>;

/** An email provider can be briefly unavailable; a few retries ride that out. */
const ACCOUNT_EMAIL_RETRY_LIMIT = 5;
const ACCOUNT_EMAIL_EXPIRY_SECONDS = 15 * 60;
/** Jobs can hold a link that opens the account, so they are deleted soon after sending. */
const ACCOUNT_EMAIL_RETENTION_SECONDS = 60 * 60;

const ACCOUNT_EMAIL_POLICY: QueuePolicy = {
  retryLimit: ACCOUNT_EMAIL_RETRY_LIMIT,
  expireInSeconds: ACCOUNT_EMAIL_EXPIRY_SECONDS,
  retentionSeconds: ACCOUNT_EMAIL_RETENTION_SECONDS,
};

/** Both processes call this at start-up, since either may start first. */
export async function declareSecurityEmailQueue(jobs: JobQueue): Promise<void> {
  await jobs.declareQueue(SECURITY_EMAIL_QUEUE, ACCOUNT_EMAIL_POLICY);
}
