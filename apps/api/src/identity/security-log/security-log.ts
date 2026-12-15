import { Injectable } from '@nestjs/common';
import {
  SecurityEventKindSchema,
  type SecurityEventKind,
  type SecurityLogEntry,
} from '@omniva/schemas';
import { Clock } from '../../platform/clock/clock.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import {
  NotifiedEventSchema,
  type SecurityNotice,
} from '../security-email/security-email-queue.js';
import { SecurityEmails } from '../security-email/security-emails.js';

/** The Security log shows the user's most recent entries; older ones stay until deletion. */
const ENTRIES_SHOWN = 200;

/** How an event is announced by email (spec A15). */
export interface NoticeOptions {
  /** Where to send it; by default the user's own verified address. */
  readonly to?: string;
  readonly secondFactorReset?: SecurityNotice['secondFactorReset'];
  /** For a password reset: whether the user's Devices were signed out with it. */
  readonly devicesSignedOut?: boolean;
}

/** Something that happened to a user's sign-in. */
export interface SecurityEvent {
  readonly kind: SecurityEventKind;
  /** The Device it happened on, when it happened on one. */
  readonly device?: string;
  /** Present when the user is to be emailed about it as well. */
  readonly notice?: NoticeOptions;
}

/**
 * The Security log (GLOSSARY.md): a user's record of sign-ins, Devices and security changes,
 * visible only to them. An entry and the email announcing it are saved in one transaction, so
 * neither happens without the other (CODING_STANDARDS §8). Entries hold no one's content.
 */
@Injectable()
export class SecurityLog {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly clock: Clock,
    private readonly emails: SecurityEmails,
  ) {}

  async record(userId: string, event: SecurityEvent): Promise<void> {
    await this.database.$scopedTransaction({ userId }, (transaction) =>
      this.recordWithin(transaction, userId, event),
    );
  }

  /** Records the event inside the caller's transaction, scoped to the user. */
  async recordWithin(
    transaction: DatabaseTransaction,
    userId: string,
    { kind, device, notice }: SecurityEvent,
  ): Promise<void> {
    const occurredAt = this.clock.now();
    await transaction.securityLogEntry.create({
      data: { userId, kind, device: device ?? null, occurredAt },
    });
    if (notice === undefined) return;

    const event = NotifiedEventSchema.parse(kind);
    const to = notice.to ?? (await verifiedAddressOf(transaction, userId));
    if (to === undefined) return;
    await this.emails.sendWithin(transaction, to, {
      kind: 'security-notice',
      event,
      device: device ?? null,
      occurredAt: occurredAt.toISOString(),
      ...(notice.secondFactorReset && { secondFactorReset: notice.secondFactorReset }),
      ...(notice.devicesSignedOut !== undefined && { devicesSignedOut: notice.devicesSignedOut }),
    });
  }

  /** The user's entries, newest first. */
  async entriesOf(userId: string): Promise<SecurityLogEntry[]> {
    const entries = await this.database.$scopedTransaction({ userId }, (transaction) =>
      transaction.securityLogEntry.findMany({
        where: { userId },
        orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }],
        take: ENTRIES_SHOWN,
      }),
    );
    return entries.map(({ id, kind, device, occurredAt }) => ({
      id,
      kind: SecurityEventKindSchema.parse(kind),
      device,
      occurredAt: occurredAt.toISOString(),
    }));
  }
}

async function verifiedAddressOf(
  transaction: DatabaseTransaction,
  userId: string,
): Promise<string | undefined> {
  const user = await transaction.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerified: true },
  });
  return user?.emailVerified === true ? user.email : undefined;
}
