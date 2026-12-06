import { randomUUID } from 'node:crypto';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import {
  SECURITY_EMAIL_QUEUE,
  type SecurityEmail,
  type SecurityEmailJob,
  declareSecurityEmailQueue,
} from './security-email-queue.js';

/**
 * Queues the emails Omniva sends a user about their sign-in as durable jobs, so a mail outage
 * delays them rather than losing them (CODING_STANDARDS §8). The worker writes and sends them.
 */
@Injectable()
export class SecurityEmails implements OnApplicationBootstrap {
  constructor(private readonly jobs: JobQueue) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareSecurityEmailQueue(this.jobs);
  }

  /** Queues a link email; each link's token is one email, however often it is asked for. */
  async sendLink(
    to: string,
    email: Exclude<SecurityEmail, { kind: 'security-notice' }>,
  ): Promise<void> {
    const job: SecurityEmailJob = { id: randomUUID(), to, email };
    await this.jobs.send(SECURITY_EMAIL_QUEUE, job, { uniqueKey: email.token });
  }

  /** Queues an email with the change that caused it, so it goes out exactly when that happens. */
  async sendWithin(transaction: DatabaseTransaction, to: string, email: SecurityEmail) {
    const job: SecurityEmailJob = { id: randomUUID(), to, email };
    await this.jobs.sendWithin(transaction, SECURITY_EMAIL_QUEUE, job);
  }
}
