import {
  parseDateValue,
  parseRecurrenceRule,
  parseTimedValue,
  type RecurrenceRule,
} from '@omniva/domain-rules';
import type {
  CalendarDate,
  RecordFields,
  RecordRecurrence,
  TypeDefinition,
} from '@omniva/schemas';
import { InvalidInput } from '../../platform/http/invalid-input.js';
import type { KeptRecurrence } from './kept-recurrence.js';

interface RecurrenceChange {
  readonly type: TypeDefinition;
  /** The record's fields once the change is made. */
  readonly fields: RecordFields;
  /** The recurrence asked for: undefined to keep the current one, null to clear it. */
  readonly requested: RecordRecurrence | null | undefined;
  /** The record before the change; undefined when it is being created. */
  readonly current?: {
    readonly recurrence: KeptRecurrence | undefined;
    readonly fields: RecordFields;
  };
}

interface Cycle {
  readonly rule: RecurrenceRule;
  readonly isAutoRenewing: boolean | undefined;
}

/**
 * The recurrence a record has once a change is made, checked against its Type: only the
 * Type's repeating Key date repeats, from the exact day it holds, and only an Obligation says
 * whether it renews automatically. The day the recurrence counts from moves only when the user
 * gives that date a new day, so a date an auto-roll moved keeps its place in the cycle (a
 * renewal on the 31st that fell on 28 February comes back to the 31st).
 */
export function recurrenceForChange({
  type,
  fields,
  requested,
  current,
}: RecurrenceChange): KeptRecurrence | undefined {
  const cycle =
    requested === undefined ? currentCycleOf(current?.recurrence) : cycleAskedFor(type, requested);
  if (cycle === undefined) return undefined;
  const field = type.recurringKeyDateField;
  if (field === undefined) throw new InvalidInput('Invalid fields: recurrence');
  const day = exactDayOf(fields[field]);
  if (day === undefined) throw new InvalidInput(`Invalid fields: fields.${field}`);

  const keepsItsStart =
    current?.recurrence !== undefined && fields[field] === current.fields[field];
  const startsOn = keepsItsStart ? current.recurrence.recurrence.startsOn : day;
  return { recurrence: { rule: cycle.rule, startsOn }, isAutoRenewing: cycle.isAutoRenewing };
}

function currentCycleOf(kept: KeptRecurrence | undefined): Cycle | undefined {
  return kept === undefined
    ? undefined
    : { rule: kept.recurrence.rule, isAutoRenewing: kept.isAutoRenewing };
}

/** The cycle asked for; none when the request clears it. */
function cycleAskedFor(type: TypeDefinition, asked: RecordRecurrence | null): Cycle | undefined {
  if (asked === null) return undefined;
  if (type.recurringKeyDateField === undefined) {
    throw new InvalidInput('Invalid fields: recurrence');
  }
  // An Obligation must say whether it renews automatically; nothing else may.
  if ((type.block === 'obligation') !== (asked.isAutoRenewing !== undefined)) {
    throw new InvalidInput('Invalid fields: recurrence.isAutoRenewing');
  }
  const rule = parseRecurrenceRule(asked.rule);
  if (rule === undefined) throw new InvalidInput('Invalid fields: recurrence.rule');
  return { rule, isAutoRenewing: asked.isAutoRenewing };
}

/** The exact day a Key date field holds, a Timed Event's start included; none otherwise. */
export function exactDayOf(value: string | number | undefined): CalendarDate | undefined {
  if (typeof value !== 'string') return undefined;
  const timed = parseTimedValue(value);
  if (timed !== undefined) return timed.date;
  const date = parseDateValue(value);
  return date?.precision === 'exact' ? date.date : undefined;
}
