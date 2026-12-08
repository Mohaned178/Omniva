import type { CalendarDate } from '@omniva/domain-types';
import { dayNumberOf } from '../calendar/day-number.js';
import { nextOccurrenceOnOrAfter } from '../recurrence/occurrences.js';
import type { RecurrenceRule } from '../recurrence/recurrence-rule.js';
import { collectKeyDates } from './collect-key-dates.js';

/** What a record holds that bears on its Key dates. */
export interface KeyDateSources {
  readonly keyDateFields: readonly string[];
  readonly fields: Readonly<Record<string, string | number>>;
  /** The Key date that repeats, with how: its day is the start the cycle counts from. */
  readonly repeating?: { readonly field: string; readonly rule: RecurrenceRule };
}

/** The Key date a record's row leads with. */
export interface NextKeyDate {
  readonly field: string;
  readonly precision: 'exact' | 'month';
  readonly day: CalendarDate;
  /** Whole days from today; negative once it has passed. */
  readonly daysUntil: number;
}

/**
 * The Key date to show a record by (frontend plan, Area list): the soonest one still ahead, a
 * repeating date counted at its next occurrence; or, when every date has gone by, the latest of
 * them, so a lapsed record still says when. None when the record holds no date.
 */
export function nextKeyDateOf(
  { keyDateFields, fields, repeating }: KeyDateSources,
  today: CalendarDate,
): NextKeyDate | undefined {
  const dates = collectKeyDates(keyDateFields, fields).flatMap((date): NextKeyDate[] => {
    if (date.precision === 'missing') return [];
    const day =
      repeating?.field === date.field && date.precision === 'exact'
        ? nextOccurrenceOnOrAfter({ rule: repeating.rule, startsOn: date.day }, today)
        : date.day;
    return [
      {
        field: date.field,
        precision: date.precision,
        day,
        daysUntil: dayNumberOf(day) - dayNumberOf(today),
      },
    ];
  });
  const ahead = dates.filter(({ daysUntil }) => daysUntil >= 0);
  const pool = ahead.length > 0 ? ahead : dates;
  return pool.reduce<NextKeyDate | undefined>(
    (best, date) => {
      if (best === undefined) return date;
      const isCloser =
        ahead.length > 0 ? date.daysUntil < best.daysUntil : date.daysUntil > best.daysUntil;
      return isCloser ? date : best;
    },
    undefined,
  );
}
