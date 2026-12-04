import { Injectable, Logger } from '@nestjs/common';
import { calendarDateIn, digestDue, isoDayOf, type DigestCadence } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import { Clock } from '../../platform/clock/clock.js';
import { dateColumnOf } from '../../platform/database/date-column.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { errorName } from '../../platform/errors/error-name.js';
import { storedQuietHoursOf } from '../../workspaces/stored-notification-times.js';
import type { UserAddress } from '../user-address.js';
import { WorkspaceRecipients } from '../workspace-recipients.js';
import { isQuietDigest, type DigestContent } from './digest-content.js';
import { DigestContents } from './digest-contents.js';
import { DigestEmails } from './digest-emails.js';
import { entriesOf } from './stored-digest-entries.js';

/** Time zone days are counted in until the user chooses one, as for reminders. */
const TIME_ZONE_UNTIL_CHOSEN = 'UTC';
/**
 * Sending an email holds its digest's row lock until the mail server answers, so it may take as
 * long as the server's own time limits allow and some more.
 */
const EMAIL_TRANSACTION_TIMEOUT_MS = 60_000;

/** A workspace as the check for due digests sees it: when and how it wants its digest. */
interface DigestWorkspace {
  readonly id: string;
  readonly createdAt: Date;
  readonly timeZone: string | null;
  readonly quietHoursStartsAt: number | null;
  readonly quietHoursEndsAt: number | null;
  readonly digestCadence: DigestCadence;
  readonly digestSuggestsConnections: boolean;
  readonly digestSaysWhenQuiet: boolean;
}

/** A digest as recorded, and whether it still owes its email. */
interface RecordedDigest {
  readonly id: string;
  readonly isSuppressed: boolean;
  readonly isEmailOwed: boolean;
  /** What it says, when it was worked out by this check. */
  readonly content: DigestContent | undefined;
}

/**
 * Delivers the digests that are due, each exactly once (ADR 0012), in two steps of their own,
 * as reminders are. First the digest is worked out and recorded under its unique key, the
 * workspace and the digest day it is for: from that commit on it is in the app, whatever
 * happens to its email, and a quiet week the user asked not to hear about is recorded too, so
 * it is not worked out again. Then the email is sent under the digest's row lock and marked
 * sent in the same transaction, so a failed send is tried again at the next check and a second
 * worker passes over a send another holds.
 */
@Injectable()
export class DigestDeliveries {
  private readonly logger = new Logger(DigestDeliveries.name);

  constructor(
    private readonly database: ScopedDatabase,
    private readonly contents: DigestContents,
    private readonly emails: DigestEmails,
    private readonly recipients: WorkspaceRecipients,
    private readonly clock: Clock,
  ) {}

  /** Delivers whatever digest is due now, workspace by workspace, each by its own clock. */
  async deliverDue(): Promise<void> {
    const now = this.clock.now();
    for (const workspace of await this.workspaces()) {
      const timeZone = workspace.timeZone ?? TIME_ZONE_UNTIL_CHOSEN;
      const times = { timeZone, quietHours: storedQuietHoursOf(workspace) };
      const dueOn = digestDue({
        cadence: workspace.digestCadence,
        now,
        times,
        createdOn: calendarDateIn(workspace.createdAt, timeZone),
      });
      if (dueOn === undefined) continue;
      try {
        await this.deliver(workspace, dueOn);
      } catch (error) {
        // Left for the next check to try again; identifiers only in the log.
        this.logger.error(
          `A digest in workspace ${workspace.id} was not delivered: ${errorName(error)}`,
        );
      }
    }
  }

  /**
   * The only look across workspaces: how each wants its digest, which the due-digest rule needs
   * for all of them at once (ADR 0021). Each digest is then worked out in its own workspace.
   */
  private async workspaces(): Promise<readonly DigestWorkspace[]> {
    return this.database.$scopedTransaction({ task: 'digests.find-due' }, (tx) =>
      tx.workspace.findMany({
        select: {
          id: true,
          createdAt: true,
          timeZone: true,
          quietHoursStartsAt: true,
          quietHoursEndsAt: true,
          digestCadence: true,
          digestSuggestsConnections: true,
          digestSaysWhenQuiet: true,
        },
      }),
    );
  }

  private async deliver(workspace: DigestWorkspace, dueOn: CalendarDate): Promise<void> {
    const recorded = await this.record(workspace, dueOn);
    if (recorded.isSuppressed || !recorded.isEmailOwed) return;
    const recipients = await this.recipients.of(workspace.id);
    if (recipients.length === 0) return;
    // An email owed from an earlier check says what is true now, as the app does.
    const content = recorded.content ?? (await this.contentOf(workspace));
    await this.sendOwedEmail(workspace.id, recorded.id, recipients, dueOn, content);
  }

  /** Records the digest under its unique key, or finds it there already. */
  private async record(workspace: DigestWorkspace, dueOn: CalendarDate): Promise<RecordedDigest> {
    const existing = await this.recordedFor(workspace.id, dueOn);
    if (existing) return existing;
    const content = await this.contentOf(workspace);
    await this.database.$scopedTransaction({ workspaceId: workspace.id }, (tx) =>
      tx.digest.createMany({
        data: {
          workspaceId: workspace.id,
          dueOn: dateColumnOf(dueOn),
          cadence: workspace.digestCadence,
          entries: entriesOf(content),
          isSuppressed: isQuietDigest(content) && !workspace.digestSaysWhenQuiet,
          createdAt: this.clock.now(),
        },
        skipDuplicates: true,
      }),
    );
    const recorded = await this.recordedFor(workspace.id, dueOn);
    if (!recorded) throw new Error(`The digest for ${isoDayOf(dueOn)} was not recorded.`);
    return { ...recorded, content };
  }

  private async recordedFor(
    workspaceId: string,
    dueOn: CalendarDate,
  ): Promise<RecordedDigest | undefined> {
    const stored = await this.database.$scopedTransaction({ workspaceId }, (tx) =>
      tx.digest.findUnique({
        where: { workspaceId_dueOn: { workspaceId, dueOn: dateColumnOf(dueOn) } },
        select: { id: true, isSuppressed: true, emailedAt: true, emailRefusedAt: true },
      }),
    );
    if (stored === null) return undefined;
    return {
      id: stored.id,
      isSuppressed: stored.isSuppressed,
      isEmailOwed: stored.emailedAt === null && stored.emailRefusedAt === null,
      content: undefined,
    };
  }

  private contentOf(workspace: DigestWorkspace): Promise<DigestContent> {
    return this.contents.of(workspace.id, {
      cadence: workspace.digestCadence,
      suggestsConnections: workspace.digestSuggestsConnections,
    });
  }

  /**
   * Emails the digest and marks it emailed in one transaction, unless another holds it. An
   * email the mail server refuses for good is marked refused instead and not tried again; the
   * digest stays in the app, and the user is told about the address (spec D53).
   */
  private async sendOwedEmail(
    workspaceId: string,
    digestId: string,
    recipients: readonly UserAddress[],
    dueOn: CalendarDate,
    content: DigestContent,
  ): Promise<void> {
    await this.database.$scopedTransaction(
      { workspaceId },
      async (tx) => {
        const [unsent] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM digest
          WHERE workspace_id = ${workspaceId} AND id = ${digestId}
            AND emailed_at IS NULL AND email_refused_at IS NULL
          FOR UPDATE SKIP LOCKED`;
        if (unsent === undefined) return;
        const outcome = await this.emails.send(recipients, {
          workspaceId,
          dueOn,
          content,
          isQuietWeek: isQuietDigest(content),
        });
        const at = this.clock.now();
        await tx.digest.update({
          where: { id: digestId },
          data: outcome === 'sent' ? { emailedAt: at } : { emailRefusedAt: at },
        });
      },
      { timeoutMs: EMAIL_TRANSACTION_TIMEOUT_MS },
    );
  }
}
