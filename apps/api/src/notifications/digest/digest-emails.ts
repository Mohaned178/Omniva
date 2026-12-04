import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import { AppConfig } from '../../platform/config/app-config.js';
import { TrackedEmail, type SendOutcome } from '../tracked-email.js';
import type { UserAddress } from '../user-address.js';
import type { DigestContent } from './digest-content.js';
import { digestEmailMessage, type DigestLinks } from './digest-email-message.js';

const RECORD_PAGE_PATH = '/app/records/';
const MESSAGE_ID_HASH_LENGTH = 32;

/** One digest to email: which it is, and what it says. */
export interface DigestToEmail {
  readonly workspaceId: string;
  readonly dueOn: CalendarDate;
  readonly content: DigestContent;
  readonly isQuietWeek: boolean;
}

/** Emails a digest to the members of the workspace it belongs to. */
@Injectable()
export class DigestEmails {
  constructor(
    private readonly email: TrackedEmail,
    private readonly config: AppConfig,
  ) {}

  /**
   * Sends the digest to each recipient, resolving to "refused" when every one refused it for
   * good. A failure that might pass rejects, and the caller tries again at its next check.
   */
  async send(recipients: readonly UserAddress[], digest: DigestToEmail): Promise<SendOutcome> {
    const outcomes: SendOutcome[] = [];
    for (const recipient of recipients) {
      const message = digestEmailMessage({
        to: recipient.address,
        content: digest.content,
        isQuietWeek: digest.isQuietWeek,
        links: this.links(),
        messageId: this.messageIdOf(digest, recipient.address),
      });
      outcomes.push(await this.email.send(recipient, message));
    }
    return outcomes.every((outcome) => outcome === 'refused') ? 'refused' : 'sent';
  }

  private links(): DigestLinks {
    const page = (path: string) => new URL(path, this.config.webOrigin).toString();
    return {
      record: (recordId) => page(`${RECORD_PAGE_PATH}${encodeURIComponent(recordId)}`),
      digest: page('/app/digest'),
      inbox: page('/app/inbox'),
      settings: page('/app/settings'),
    };
  }

  /** Derived from the digest's unique key, never from content, so every attempt carries it. */
  private messageIdOf({ workspaceId, dueOn }: DigestToEmail, to: string): string {
    const key = [workspaceId, isoDayOf(dueOn), to].join(':');
    const hash = createHash('sha256').update(key).digest('hex').slice(0, MESSAGE_ID_HASH_LENGTH);
    return `<digest.${hash}@${new URL(this.config.webOrigin).hostname}>`;
  }
}
