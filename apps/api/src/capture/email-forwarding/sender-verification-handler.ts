import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { EmailSender } from '../../platform/email/email-sender.js';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import {
  SENDER_VERIFICATION_QUEUE,
  SenderVerificationJobSchema,
  declareSenderVerificationQueue,
} from './sender-verification-queue.js';

const POLLING_INTERVAL_SECONDS = 1;
const SUBJECT = 'Confirm this address for forwarding to Omniva';

/** Worker side: emails each queued verification link to the address it confirms. */
@Injectable()
export class SenderVerificationHandler implements OnApplicationBootstrap {
  constructor(
    private readonly jobs: JobQueue,
    private readonly email: EmailSender,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareSenderVerificationQueue(this.jobs);
    await this.jobs.work(
      SENDER_VERIFICATION_QUEUE,
      { pollingIntervalSeconds: POLLING_INTERVAL_SECONDS },
      async (data) => {
        const { to, verificationUrl } = SenderVerificationJobSchema.parse(data);
        await this.email.send({ to, subject: SUBJECT, text: messageText(verificationUrl) });
      },
    );
  }
}

function messageText(verificationUrl: string): string {
  return [
    'Someone asked to forward email into Omniva from this address.',
    '',
    'To allow it, open this link while signed in to Omniva:',
    verificationUrl,
    '',
    'The link works for 7 days. If this was not you, ignore this email and nothing will change.',
  ].join('\n');
}
