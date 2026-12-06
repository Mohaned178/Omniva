import { Injectable } from '@nestjs/common';
import type { CaptureChannel } from '@omniva/domain-rules';
import { MAX_FILES_PER_CAPTURE } from '@omniva/schemas';
import {
  InboundFiles,
  type EmailAttachment,
  type StoredEmailAttachment,
} from '../../files/inbound-files.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import { ProductEvents } from '../../platform/measurement/product-events.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { SuggestionRequests } from '../suggestions/suggestion-requests.js';
import { captureTextOf } from './capture-text.js';

/** A forwarded email, once Omniva has decided to accept it. */
export interface ForwardedEmail {
  /** The address that forwarded it. */
  readonly sender: string;
  readonly subject: string;
  readonly body: string;
  /** Its own id, when it carries one. */
  readonly messageId: string | undefined;
  readonly attachments: readonly EmailAttachment[];
}

/** PostgreSQL's unique violation, as Prisma reports it. */
const UNIQUE_VIOLATION = 'P2002';

/**
 * Forwarded emails becoming Captures in a user's Inbox (ADR 0005): the text and sender are
 * kept, attachments become files waiting in the Capture to be scanned. Nothing but the Capture
 * is made, whatever the email says.
 */
@Injectable()
export class EmailCaptures {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly files: InboundFiles,
    private readonly suggestionRequests: SuggestionRequests,
    private readonly clock: Clock,
    private readonly productEvents: ProductEvents,
  ) {}

  /**
   * Saves the email as a Capture. An email the provider delivers again, as it does when an
   * answer was lost, makes no second one: the Capture's message id is unique in its workspace.
   */
  async capture(access: WorkspaceAccess, email: ForwardedEmail): Promise<void> {
    if (await this.isAlreadyCaptured(access, email.messageId)) return;
    const { kept, notKept } = this.partition(email.attachments);
    const stored: StoredEmailAttachment[] = [];
    try {
      for (const attachment of kept)
        stored.push(await this.files.store(access.workspaceId, attachment));
      await this.save(access, email, stored, notKept);
    } catch (error) {
      await this.files.discard(stored);
      if (isUniqueViolation(error)) return;
      throw error;
    }
  }

  private async save(
    access: WorkspaceAccess,
    email: ForwardedEmail,
    stored: readonly StoredEmailAttachment[],
    notKept: readonly string[],
  ): Promise<void> {
    await this.database.$scopedTransaction(access, async (transaction) => {
      const capture = await transaction.capture.create({
        data: {
          workspaceId: access.workspaceId,
          capturedBy: access.userId,
          text: captureTextOf(email.subject, email.body, notKept),
          capturedAt: this.clock.now(),
          emailMessageId: email.messageId ?? null,
          emailSender: email.sender,
          emailSubject: email.subject,
        },
        select: { id: true },
      });
      await this.files.hold(transaction, access, capture.id, stored);
      await this.suggestionRequests.ask(transaction, access.workspaceId, capture.id);
      await this.productEvents.note(transaction, {
        name: 'capture-added',
        userId: access.userId,
        subjectId: capture.id,
        detail: 'email' satisfies CaptureChannel,
      });
    });
  }

  private async isAlreadyCaptured(
    access: WorkspaceAccess,
    messageId: string | undefined,
  ): Promise<boolean> {
    if (messageId === undefined) return false;
    const found = await this.database.$scopedTransaction(access, (transaction) =>
      transaction.capture.findFirst({
        where: { workspaceId: access.workspaceId, emailMessageId: messageId },
        select: { id: true },
      }),
    );
    return found !== null;
  }

  /** The attachments a Capture can hold, and the names of those it cannot. */
  private partition(attachments: readonly EmailAttachment[]): {
    readonly kept: readonly EmailAttachment[];
    readonly notKept: readonly string[];
  } {
    const fits = attachments.filter(({ content }) => this.files.isAllowedSize(content.length));
    const kept = fits.slice(0, MAX_FILES_PER_CAPTURE);
    const keptSet = new Set(kept);
    return {
      kept,
      notKept: attachments.filter((attachment) => !keptSet.has(attachment)).map(({ name }) => name),
    };
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === UNIQUE_VIOLATION
  );
}
