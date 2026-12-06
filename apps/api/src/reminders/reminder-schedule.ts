import { Injectable } from '@nestjs/common';
import { outstandingDueNotices } from '@omniva/domain-rules';
import { Clock } from '../platform/clock/clock.js';
import { dateColumnOf } from '../platform/database/date-column.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import type { RemindableKeyDate } from '../records/key-dates/key-date-reader.js';
import { KeyDateReader } from '../records/key-dates/key-date-reader.js';
import type { Occurrence } from './occurrence.js';
import { handlingOf, type StoredHandling } from './stored-handling.js';

/** An occurrence's delivery or handling, read for one record. */
type OfRecord<T extends Occurrence> = Omit<T, 'recordId'>;

interface StoredDelivery extends Occurrence {
  readonly daysBefore: number;
  readonly isUrgent: boolean;
  readonly emailedAt: Date | null;
  readonly emailRefusedAt: Date | null;
}

/** One due notice of a record, as the schedule holds it. */
export interface ScheduledNotice {
  readonly fieldKey: string;
  readonly occursOn: Date;
  readonly daysBefore: number;
  readonly remindOn: Date;
  readonly lapsesOn: Date;
}

/**
 * The derived schedule of due notices (ADR 0012), one record at a time. It is rebuilt from the
 * record's Key dates and their reminder rules, what was delivered and how the user handled each
 * reminder, so it can be emptied and rebuilt at any time (ADR 0008).
 */
@Injectable()
export class ReminderSchedule {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly keyDates: KeyDateReader,
    private readonly clock: Clock,
  ) {}

  /** Rebuilds the record's due notices as Omniva, in its workspace. */
  async rebuildFor(workspaceId: string, recordId: string): Promise<void> {
    await this.database.$scopedTransaction({ workspaceId }, (transaction) =>
      this.rebuild(transaction, workspaceId, recordId),
    );
  }

  /**
   * Makes the record's due notices exactly what its sources give, inside the caller's
   * transaction. An archived or deleted record has none. Safe to repeat.
   */
  async rebuild(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<void> {
    const notices = await this.expectedOf(transaction, workspaceId, recordId);
    await this.replace(transaction, workspaceId, recordId, notices);
  }

  /** The due notices the record's sources give now: what its schedule should hold. */
  async expectedOf(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<readonly ScheduledNotice[]> {
    const keyDates = await this.keyDates.ofRecord(transaction, workspaceId, recordId);
    const deliveries = await transaction.reminderDelivery.findMany({
      where: { workspaceId, recordId },
      select: {
        fieldKey: true,
        occursOn: true,
        daysBefore: true,
        isUrgent: true,
        emailedAt: true,
        emailRefusedAt: true,
      },
    });
    const handlings = await transaction.reminderHandling.findMany({
      where: { workspaceId, recordId },
      select: { fieldKey: true, occursOn: true, status: true, snoozedUntil: true },
    });
    return keyDates.flatMap((keyDate) => noticeRowsOf(keyDate, deliveries, handlings));
  }

  /**
   * Replaces the record's due notices with these. A notice that was there already keeps when it
   * was first scheduled, so rebuilding never makes a late reminder look on time.
   */
  async replace(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
    notices: readonly ScheduledNotice[],
  ): Promise<void> {
    const kept = await transaction.reminderNotice.findMany({
      where: { workspaceId, recordId },
      select: { fieldKey: true, occursOn: true, daysBefore: true, scheduledAt: true },
    });
    await transaction.reminderNotice.deleteMany({ where: { workspaceId, recordId } });
    if (notices.length === 0) return;
    const now = this.clock.now();
    const scheduledAtOf = (notice: ScheduledNotice) =>
      kept.find((old) => isSameNotice(old, notice))?.scheduledAt ?? now;
    await transaction.reminderNotice.createMany({
      data: notices.map((notice) => ({
        workspaceId,
        recordId,
        ...notice,
        scheduledAt: scheduledAtOf(notice),
      })),
    });
  }
}

/** Whether two notices remind of the same occurrence by the same rule. */
function isSameNotice(
  a: Pick<ScheduledNotice, 'fieldKey' | 'occursOn' | 'daysBefore'>,
  b: Pick<ScheduledNotice, 'fieldKey' | 'occursOn' | 'daysBefore'>,
): boolean {
  return (
    a.fieldKey === b.fieldKey &&
    a.occursOn.getTime() === b.occursOn.getTime() &&
    a.daysBefore === b.daysBefore
  );
}

/** The rows of one Key date's outstanding due notices, for the day it has now. */
function noticeRowsOf(
  keyDate: RemindableKeyDate,
  deliveries: readonly OfRecord<StoredDelivery>[],
  handlings: readonly OfRecord<Occurrence & StoredHandling>[],
): readonly ScheduledNotice[] {
  if (keyDate.date === undefined || keyDate.record.isArchived) return [];
  const occursOn = dateColumnOf(keyDate.date.day);
  const isThisOccurrence = (stored: OfRecord<Occurrence>): boolean =>
    stored.fieldKey === keyDate.fieldKey && stored.occursOn.getTime() === occursOn.getTime();

  return outstandingDueNotices({
    keyDate: keyDate.date,
    daysBefore: keyDate.reminderDaysBefore,
    deliveredDaysBefore: deliveries
      .filter((delivery) => isThisOccurrence(delivery) && isFullyDelivered(delivery))
      .map(({ daysBefore }) => daysBefore),
    handling: handlingOf(handlings.find(isThisOccurrence)),
  }).map(({ daysBefore, remindOn, lapsesOn }) => ({
    fieldKey: keyDate.fieldKey,
    occursOn,
    daysBefore,
    remindOn: dateColumnOf(remindOn),
    lapsesOn: dateColumnOf(lapsesOn),
  }));
}

/**
 * A delivery is done once it has reached the app and, if urgent, its email has gone through or
 * been refused for good.
 * Until then its notice stays on the schedule, so the next check sends the email still owed
 * (ADR 0012) even after the schedule has been rebuilt.
 */
function isFullyDelivered({
  isUrgent,
  emailedAt,
  emailRefusedAt,
}: OfRecord<StoredDelivery>): boolean {
  return !isUrgent || emailedAt !== null || emailRefusedAt !== null;
}
