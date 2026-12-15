import { Injectable } from '@nestjs/common';
import {
  collectKeyDates,
  daysTodayCanBe,
  formatRecurrenceRule,
  nextOccurrenceOnOrAfter,
  passingOf,
  repeatsOnItsOwn,
  type CollectedKeyDate,
  type KeyDatePassing,
} from '@omniva/domain-rules';
import {
  reminderRulesFor,
  type CalendarDate,
  type LifecycleState,
  type RecordFields,
  type ReminderRule,
  type TypeDefinition,
} from '@omniva/schemas';
import { dateColumnOf } from '../../platform/database/date-column.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import type { KeptRecurrence } from '../recurrence/kept-recurrence.js';
import { keyDateRoleOf } from './key-date-roles.js';

interface RecordKeyDates {
  readonly workspaceId: string;
  readonly recordId: string;
  readonly type: TypeDefinition;
  readonly fields: RecordFields;
  readonly reminderRules: readonly ReminderRule[];
  readonly lifecycleState: LifecycleState | null;
  readonly isArchived: boolean;
  readonly recurrence: KeptRecurrence | undefined;
  /** When the change is made, for a recurring Event's first occurrence still to come. */
  readonly now: Date;
}

/** One of a record's Key dates, in its workspace. */
export interface KeyDateOfRecord {
  readonly workspaceId: string;
  readonly recordId: string;
  readonly fieldKey: string;
}

/**
 * The one Key-date collection, which Records core keeps in step with each record's date
 * fields, reminder rules and recurrence (spec, Records core). Reminders, the calendar and the
 * Overview read only from it. It is derived from the records, so replacing a record's rows is
 * safe to repeat (ADR 0008).
 */
@Injectable()
export class KeyDateCollection {
  /**
   * Makes the record's rows exactly the Key dates its fields hold, inside the change's
   * transaction. Resolves to whether one of them now has a day and a reminder rule, so that
   * the record reminds of something.
   */
  async keepInStepWith(transaction: DatabaseTransaction, record: RecordKeyDates): Promise<boolean> {
    const { workspaceId, recordId, type, fields } = record;
    await transaction.keyDate.deleteMany({ where: { recordId, workspaceId } });
    // An Item that is disposed of, an Obligation that has ended or a Task that is done has nothing
    // left to remind of.
    if (hasNoKeyDatesLeft(record.lifecycleState)) return false;
    const rows = collectKeyDates(type.keyDateFields, fields).map((keyDate) =>
      rowOf(keyDate, record),
    );
    if (rows.length === 0) return false;
    await transaction.keyDate.createMany({
      data: rows.map((row) => ({ workspaceId, recordId, ...row })),
    });
    return rows.some(
      ({ date, reminderDaysBefore }) => date !== null && reminderDaysBefore.length > 0,
    );
  }

  /** Moves a Key date on to another occurrence, as when its last one has passed. */
  async moveToOccurrence(
    transaction: DatabaseTransaction,
    { workspaceId, recordId, fieldKey, to }: KeyDateOfRecord & { readonly to: CalendarDate },
  ): Promise<void> {
    await transaction.keyDate.updateMany({
      where: { workspaceId, recordId, fieldKey },
      data: { date: dateColumnOf(to) },
    });
  }

  /** Clears what the Key date's passing calls for, once it has been dealt with. */
  async clearPassing(
    transaction: DatabaseTransaction,
    { workspaceId, recordId, fieldKey }: KeyDateOfRecord,
  ): Promise<void> {
    await transaction.keyDate.updateMany({
      where: { workspaceId, recordId, fieldKey },
      data: { passing: null },
    });
  }
}

/** The states a record is past reminding in: its Key dates are kept only while it is in use. */
function hasNoKeyDatesLeft(state: LifecycleState | null): boolean {
  return state === 'disposed' || state === 'ended' || state === 'done';
}

function rowOf(keyDate: CollectedKeyDate, record: RecordKeyDates) {
  const { reminderRules } = record;
  const reminderDaysBefore = reminderRulesFor(reminderRules, keyDate.field).map(
    ({ daysBefore }) => daysBefore,
  );
  if (keyDate.precision === 'missing') {
    return {
      fieldKey: keyDate.field,
      precision: keyDate.precision,
      date: null,
      reminderDaysBefore,
    };
  }
  const repeats = repeatsOnItsOwnOf(keyDate.field, record);
  const passing = passingOfKeyDate(keyDate.field, repeats, record);
  return {
    fieldKey: keyDate.field,
    precision: keyDate.precision,
    date: dateColumnOf(dayHeld(keyDate.day, passing, repeats, record.now)),
    reminderDaysBefore,
    recurrenceRule: repeats === undefined ? null : formatRecurrenceRule(repeats.rule),
    recurrenceStartsOn: repeats === undefined ? null : dateColumnOf(repeats.startsOn),
    minuteOfDay: keyDate.time?.minuteOfDay ?? null,
    timeZone: keyDate.time?.timeZone ?? null,
    passing: passing ?? null,
  };
}

/** The recurrence the collection holds for a Key date: only where occurrences come on their own. */
export function repeatsOnItsOwnOf(
  field: string,
  { type, recurrence }: Pick<RecordKeyDates, 'type' | 'recurrence'>,
): KeptRecurrence | undefined {
  if (field !== type.recurringKeyDateField || recurrence === undefined) return undefined;
  const isAutoRenewing = recurrence.isAutoRenewing === true;
  return repeatsOnItsOwn({ block: type.block, isAutoRenewing }) ? recurrence : undefined;
}

export function passingOfKeyDate(
  field: string,
  repeats: KeptRecurrence | undefined,
  {
    type,
    lifecycleState,
    isArchived,
  }: Pick<RecordKeyDates, 'type' | 'lifecycleState' | 'isArchived'>,
): KeyDatePassing | undefined {
  return passingOf({
    block: type.block,
    role: keyDateRoleOf(type, field),
    lifecycleState: lifecycleState ?? undefined,
    isArchived,
    hasRecurrence: repeats !== undefined,
    isAutoRenewing: repeats?.isAutoRenewing === true,
  });
}

/**
 * The day the collection holds: the field's own, or for a recurring Event its first occurrence
 * not yet over anywhere on Earth. Counting from the earliest "today" never skips an occurrence
 * still to come in the user's zone; the worker moves it on at the user's own midnight.
 */
function dayHeld(
  day: CalendarDate,
  passing: KeyDatePassing | undefined,
  repeats: KeptRecurrence | undefined,
  now: Date,
): CalendarDate {
  if (passing !== 'next_occurrence' || repeats === undefined) return day;
  return nextOccurrenceOnOrAfter(repeats, daysTodayCanBe(now).earliest);
}
