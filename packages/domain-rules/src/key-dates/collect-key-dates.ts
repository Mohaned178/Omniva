import type { CalendarDate } from '@omniva/domain-types';
import { parseTimedValue } from '../timed/timed-value.js';
import { parseDateValue } from './parse-date-value.js';

/** A Timed Event's local time of day and the time zone it keeps (GLOSSARY.md, Timed Event). */
export interface TimeOfDayIn {
  /** Minutes since local midnight, 0 to 1439. */
  readonly minuteOfDay: number;
  readonly timeZone: string;
}

/** A record's Key date as the collection holds it. */
export type CollectedKeyDate =
  | {
      readonly field: string;
      readonly precision: 'exact' | 'month';
      /** The exact day, or the first of the month for a month-only date. */
      readonly day: CalendarDate;
      /** Set only for a Timed Event's start, whose day is the one in its own time zone. */
      readonly time?: TimeOfDayIn;
    }
  | { readonly field: string; readonly precision: 'missing' };

/**
 * The Key dates a record holds, read from its fields. A Key date field the record doesn't
 * hold is not a missing date: only a date the user marked missing is, so a record that
 * starts with just a title doesn't fill the attention list.
 */
export function collectKeyDates(
  keyDateFields: readonly string[],
  fields: Readonly<Record<string, string | number>>,
): readonly CollectedKeyDate[] {
  return keyDateFields.flatMap((field) => {
    const text = fields[field];
    const collected = typeof text === 'string' ? keyDateOf(field, text) : undefined;
    return collected === undefined ? [] : [collected];
  });
}

function keyDateOf(field: string, text: string): CollectedKeyDate | undefined {
  const timed = parseTimedValue(text);
  if (timed !== undefined) {
    const { date, minuteOfDay, timeZone } = timed;
    return { field, precision: 'exact', day: date, time: { minuteOfDay, timeZone } };
  }
  const value = parseDateValue(text);
  switch (value?.precision) {
    case undefined:
      return undefined;
    case 'exact':
      return { field, precision: 'exact', day: value.date };
    case 'month':
      return { field, precision: 'month', day: { year: value.year, month: value.month, day: 1 } };
    case 'missing':
      return { field, precision: 'missing' };
    default: {
      const unknownPrecision: never = value;
      throw new Error(`Unknown precision ${String(unknownPrecision)}`);
    }
  }
}
