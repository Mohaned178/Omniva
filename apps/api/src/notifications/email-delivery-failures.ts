import { Injectable } from '@nestjs/common';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';

/** The angle brackets a Message-ID header may or may not carry, depending on who reports it. */
const MESSAGE_ID_BRACKETS = /^<|>$/g;

/** Which email failed, as far as is known: each kind of id keeps one email counted once. */
export interface FailedEmail {
  /** The email's Message-ID, the same on every attempt to send it and in every report. */
  readonly messageId?: string | undefined;
  /** The mail provider's id for its report, the same when it posts the report again. */
  readonly reportId?: string | undefined;
}

/**
 * Notes each email that failed to go out, by when and which email alone, so a spike of them can
 * be noticed (spec, Operations). No address, user or content is kept: it is no one's data.
 */
@Injectable()
export class EmailDeliveryFailures {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly clock: Clock,
  ) {}

  /** Notes a failure; one of an email already noted adds nothing. */
  async note({ messageId, reportId }: FailedEmail): Promise<void> {
    const emailKey =
      messageId !== undefined
        ? `message:${messageId.replace(MESSAGE_ID_BRACKETS, '')}`
        : reportId === undefined
          ? undefined
          : `report:${reportId}`;
    await this.database.$scopedTransaction({}, (tx) =>
      tx.emailDeliveryFailure.createMany({
        data: [{ failedAt: this.clock.now(), emailKey: emailKey ?? null }],
        skipDuplicates: true,
      }),
    );
  }

  /** How many emails failed from then until now. */
  async countSince(since: Date): Promise<number> {
    return this.database.$scopedTransaction({}, (tx) =>
      tx.emailDeliveryFailure.count({
        where: { failedAt: { gte: since, lte: this.clock.now() } },
      }),
    );
  }

  /** Forgets the failures from before then, which no spike looks at any more. */
  async forgetBefore(since: Date): Promise<void> {
    await this.database.$scopedTransaction({}, (tx) =>
      tx.emailDeliveryFailure.deleteMany({ where: { failedAt: { lt: since } } }),
    );
  }
}
