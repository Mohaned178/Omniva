import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { TestNotificationResult } from '@omniva/schemas';
import type { SignedInUser } from '../identity/authentication.js';
import { AppConfig } from '../platform/config/app-config.js';
import { errorName } from '../platform/errors/error-name.js';
import { TrackedEmail } from './tracked-email.js';

const TEST_SUBJECT = 'Test notification from Omniva';
const TEST_TEXT = [
  'This is the test notification you asked for.',
  '',
  'Your reminders will reach you here. If this email went to your spam folder, mark it as',
  'not spam so the next ones arrive in your inbox.',
].join('\n');

/**
 * Sends the user a test notification now, so they know reminders reach them (spec D51;
 * GLOSSARY.md, Test notification). It goes at once, even in quiet hours: the user asked for it
 * at this moment, and quiet hours keep Omniva from interrupting them unasked. It is sent while
 * the user waits, so they hear at once whether the mail server took it.
 */
@Injectable()
export class TestNotifications {
  private readonly logger = new Logger(TestNotifications.name);

  constructor(
    private readonly email: TrackedEmail,
    private readonly config: AppConfig,
  ) {}

  async send({ userId, email: address }: SignedInUser): Promise<TestNotificationResult> {
    try {
      const outcome = await this.email.send(
        { userId, address },
        {
          subject: TEST_SUBJECT,
          text: TEST_TEXT,
          messageId: `<test.${randomUUID()}@${new URL(this.config.webOrigin).hostname}>`,
        },
      );
      return { sentTo: address, outcome };
    } catch (error) {
      // The mail service could not take it for now; nothing says the address is at fault.
      this.logger.warn(`A test notification for user ${userId} was not sent: ${errorName(error)}`);
      return { sentTo: address, outcome: 'failed' };
    }
  }
}
