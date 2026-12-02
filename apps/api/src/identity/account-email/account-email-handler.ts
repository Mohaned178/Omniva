import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { AppConfig } from '../../platform/config/app-config.js';
import { EmailSender } from '../../platform/email/email-sender.js';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import {
  ACCOUNT_EMAIL_QUEUE,
  AccountEmailJobSchema,
  declareAccountEmailQueue,
} from './account-email-queue.js';
import { accountEmailMessage } from './account-email-message.js';

const POLLING_INTERVAL_SECONDS = 1;
/**
 * One action can queue several emails, so each poll takes a few. A batch that fails is sent
 * again whole; each email keeps its Message-ID, so a mail system can tell a repeat.
 */
const BATCH_SIZE = 10;

/** Worker side: writes and sends each queued email about a user's sign-in. */
@Injectable()
export class AccountEmailHandler implements OnApplicationBootstrap {
  constructor(
    private readonly jobs: JobQueue,
    private readonly email: EmailSender,
    private readonly config: AppConfig,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareAccountEmailQueue(this.jobs);
    await this.jobs.work(
      ACCOUNT_EMAIL_QUEUE,
      { pollingIntervalSeconds: POLLING_INTERVAL_SECONDS, batchSize: BATCH_SIZE },
      async (data) => {
        const { id, to, email } = AccountEmailJobSchema.parse(data);
        const { hostname } = new URL(this.config.webOrigin);
        await this.email.send({
          to,
          ...accountEmailMessage(email, this.config.webOrigin),
          messageId: `<account.${id}@${hostname}>`,
        });
      },
    );
  }
}
