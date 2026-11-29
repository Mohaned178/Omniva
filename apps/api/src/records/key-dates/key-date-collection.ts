import { Injectable } from '@nestjs/common';
import {
  collectKeyDates,
  daysTodayCanBe,
  formatRecurrenceRule,
  nextOccurrenceOnOrAfter,
  passingOf,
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

/** One of a record's Key dates. */
interface KeyDateOfRecord {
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
  /** Makes the record's rows exactly the Key dates its fields hold, inside the change's transaction. */
  async keepInStepWith(transaction: DatabaseTransaction, record: RecordKeyDates): Promise<void> {
    const { workspaceId, recordId, type, fields } = record;
    await transaction.keyDate.deleteMany({ where: { recordId, workspaceId } });
    const keyDates = collectKeyDates(type.keyDateFields, fields);
    if (keyDates.length === 0) return;
    await transaction.keyDate.createMany({
      data: keyDates.map((keyDate) => ({ workspaceId, recordId, ...rowOf(keyDate, record) })),
    });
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

  /** Notes that what the Key date's passing called for has been dealt with. */
  async settlePassing(
    transaction: DatabaseTransaction,
    { workspaceId, recordId, fieldKey }: KeyDateOfRecord,
  ): Promise<void> {
    await transaction.keyDate.updateMany({
      where: { workspaceId, recordId, fieldKey },
      data: { passing: null },
    });
  }
}

function rowOf(keyDate: CollectedKeyDate, record: RecordKeyDates) {
  const { type, reminderRules } = record;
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
  const repeats = repeatsOnItsOwn(keyDate.field, record);
  const passing = passingOfKeyDate(keyDate.field, repeats, record);
  return {
    fieldKey: keyDate.field,
    precision: keyDate.precision,
    date: dateColumnOf(dayHeld(keyDate.day, passing, repeats, record.now)),
    reminderDaysBefore,
    recurrenceRule: repeats === undefined ? null : formatRecurrenceRule(repeats.recurrence.rule),
    recurrenceStartsOn: repeats === undefined ? null : dateColumnOf(repeats.recurrence.startsOn),
    minuteOfDay: keyDate.time?.minuteOfDay ?? null,
    timeZone: keyDate.time?.timeZone ?? null,
    passing: passing ?? null,
  };
}

/**
 * The recurrence the collection holds for a Key date: only where its occurrences come on their
 * own. An Obligation that needs the user to renew it has a cycle, but its next renewal is not
 * real until the user enters it, so its date is one occurrence alone.
 */
function repeatsOnItsOwn(
  field: string,
  { type, recurrence }: RecordKeyDates,
): KeptRecurrence | undefined {
  if (field !== type.recurringKeyDateField || recurrence === undefined) return undefined;
  if (type.block === 'obligation' && recurrence.isAutoRenewing !== true) return undefined;
  return recurrence;
}

function passingOfKeyDate(
  field: string,
  repeats: KeptRecurrence | undefined,
  { type, lifecycleState, isArchived }: RecordKeyDates,
): KeyDatePassing | undefined {
  return passingOf({
    block: type.block,
    role: roleOf(type, field),
    lifecycleState: lifecycleState ?? undefined,
    isArchived,
    hasRecurrence: repeats !== undefined,
    isAutoRenewing: repeats?.isAutoRenewing === true,
  });
}

function roleOf(type: TypeDefinition, field: string) {
  if (field === type.recurringKeyDateField) return 'recurring' as const;
  if (field === type.expiryKeyDateField) return 'expiry' as const;
  return undefined;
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
  return nextOccurrenceOnOrAfter(repeats.recurrence, daysTodayCanBe(now).earliest);
}
