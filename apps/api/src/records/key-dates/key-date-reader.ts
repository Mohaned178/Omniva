import { Injectable } from '@nestjs/common';
import {
  calendarDateOf,
  type DatedKeyDate,
  type Recurrence,
  type TimeOfDayIn,
} from '@omniva/domain-rules';
import type { Block, CalendarDate, LifeModule, LifecycleState } from '@omniva/schemas';
import type { Prisma } from '../../generated/prisma/client.js';
import { dateColumnOf } from '../../platform/database/date-column.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { RecordNotFound } from '../errors/record-not-found.js';
import { storedRecurrenceOf } from '../recurrence/stored-recurrence.js';

/** A record's Key date as reminders see it. */
export interface RemindableKeyDate {
  readonly recordId: string;
  readonly fieldKey: string;
  /** Undefined when the user marked the date missing. */
  readonly date: DatedKeyDate | undefined;
  /** When its reminders come, as days before it. */
  readonly reminderDaysBefore: readonly number[];
  /** How it repeats, when its occurrences come on their own; its day is then its next one. */
  readonly recurrence: Recurrence | undefined;
  /** A Timed Event's local time of day and the time zone it keeps. */
  readonly time: TimeOfDayIn | undefined;
  readonly record: {
    readonly title: string;
    readonly typeKey: string;
    readonly isArchived: boolean;
    readonly block: Block;
    readonly lifecycleState: LifecycleState | null;
    readonly homeModule: LifeModule;
  };
}

const REMINDABLE_SELECT = {
  recordId: true,
  fieldKey: true,
  precision: true,
  date: true,
  reminderDaysBefore: true,
  recurrenceRule: true,
  recurrenceStartsOn: true,
  minuteOfDay: true,
  timeZone: true,
  record: {
    select: {
      title: true,
      typeKey: true,
      isArchived: true,
      block: true,
      lifecycleState: true,
      homeModule: true,
    },
  },
} as const satisfies Prisma.KeyDateSelect;

/** Which Key dates the attention list may show. */
export interface AttentionWindow {
  /** Dates on these days, inclusive. */
  readonly from: CalendarDate;
  readonly to: CalendarDate;
  /** Records whose Key dates are wanted wherever they fall, such as those reminded of. */
  readonly alsoOfRecords: readonly string[];
}

/** Which dated Key dates of records in use a read wants. */
export interface DatedWindow {
  /** Dates on or after this day; open-ended before when absent. */
  readonly from?: CalendarDate;
  /** Dates on or before this day. */
  readonly to: CalendarDate;
  /**
   * Also the Key dates that repeat and start before `from`, since an occurrence of theirs may
   * fall in the window though the day they hold now does not.
   */
  readonly includeRepeating?: boolean;
  readonly block?: Block;
  readonly lifecycleState?: LifecycleState;
}

type KeyDateRow = Prisma.KeyDateGetPayload<{ select: typeof REMINDABLE_SELECT }>;

/**
 * Records core's interface for reading the Key-date collection, for Scheduling & Reminders
 * (CODING_STANDARDS §3, interface segregation). It works inside the caller's scoped
 * transaction, so what it reads is consistent with what the caller then writes.
 */
@Injectable()
export class KeyDateReader {
  /** The Key dates of one record, in field order; none when the record is gone. */
  async ofRecord(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<readonly RemindableKeyDate[]> {
    const rows = await transaction.keyDate.findMany({
      where: { workspaceId, recordId },
      orderBy: { fieldKey: 'asc' },
      select: REMINDABLE_SELECT,
    });
    return rows.map(toRemindable);
  }

  /** The Key dates of one record, which must be in the workspace. */
  async ofKnownRecord(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<readonly RemindableKeyDate[]> {
    const record = await transaction.record.findFirst({
      where: { id: recordId, workspaceId },
      select: { id: true },
    });
    if (record === null) throw new RecordNotFound('No such record.');
    return this.ofRecord(transaction, workspaceId, recordId);
  }

  /**
   * The Key dates of the workspace's records in use that fall in the window, those marked
   * missing, and all of the records asked for, soonest first. Archived records are put away,
   * so their dates are left out.
   */
  async inAttentionWindow(
    transaction: DatabaseTransaction,
    workspaceId: string,
    { from, to, alsoOfRecords }: AttentionWindow,
  ): Promise<readonly RemindableKeyDate[]> {
    const rows = await transaction.keyDate.findMany({
      where: {
        workspaceId,
        record: { isArchived: false },
        OR: [
          { precision: 'missing' },
          { date: { gte: dateColumnOf(from), lte: dateColumnOf(to) } },
          { recordId: { in: [...alsoOfRecords] } },
        ],
      },
      orderBy: [{ date: 'asc' }, { recordId: 'asc' }, { fieldKey: 'asc' }],
      select: REMINDABLE_SELECT,
    });
    return rows.map(toRemindable);
  }

  /**
   * The dated Key dates of the workspace's records in use that match the window, soonest
   * first. Those marked missing have no day, so they are never among them.
   */
  async datedWithin(
    transaction: DatabaseTransaction,
    workspaceId: string,
    { from, to, includeRepeating = false, block, lifecycleState }: DatedWindow,
  ): Promise<readonly RemindableKeyDate[]> {
    const inWindow = {
      date: { ...(from !== undefined && { gte: dateColumnOf(from) }), lte: dateColumnOf(to) },
    };
    const rows = await transaction.keyDate.findMany({
      where: {
        workspaceId,
        precision: { not: 'missing' },
        record: {
          isArchived: false,
          ...(block !== undefined && { block }),
          ...(lifecycleState !== undefined && { lifecycleState }),
        },
        ...(includeRepeating
          ? { OR: [inWindow, { recurrenceRule: { not: null }, date: { lte: dateColumnOf(to) } }] }
          : inWindow),
      },
      orderBy: [{ date: 'asc' }, { recordId: 'asc' }, { fieldKey: 'asc' }],
      select: REMINDABLE_SELECT,
    });
    return rows.map(toRemindable);
  }
}

function toRemindable(row: KeyDateRow): RemindableKeyDate {
  return {
    recordId: row.recordId,
    fieldKey: row.fieldKey,
    date:
      row.precision === 'missing' || row.date === null
        ? undefined
        : { precision: row.precision, day: calendarDateOf(row.date) },
    reminderDaysBefore: row.reminderDaysBefore,
    recurrence: storedRecurrenceOf(row),
    time:
      row.minuteOfDay === null || row.timeZone === null
        ? undefined
        : { minuteOfDay: row.minuteOfDay, timeZone: row.timeZone },
    record: row.record,
  };
}
