import { describe, expect, it } from 'vitest';
import type { CalendarDate } from '@omniva/domain-types';
import { nextDueAfterDone } from './next-due-after-done.js';
import { parseRecurrenceRule } from './recurrence-rule.js';

const date = (year: number, month: number, day: number): CalendarDate => ({ year, month, day });

function recurrence(rule: string, startsOn: CalendarDate) {
  const parsed = parseRecurrenceRule(rule);
  if (parsed === undefined) throw new Error(`Bad rule ${rule}`);
  return { rule: parsed, startsOn };
}

describe('the next due day of a recurring Task that is done', () => {
  const yearly = recurrence('FREQ=YEARLY', date(2026, 6, 1));

  it('is the next occurrence when the Task is done on its due day', () => {
    expect(nextDueAfterDone(yearly, { due: date(2027, 6, 1), today: date(2027, 6, 1) })).toEqual(
      date(2028, 6, 1),
    );
  });

  it('is the occurrence after the due day when the Task is done early', () => {
    expect(nextDueAfterDone(yearly, { due: date(2027, 6, 1), today: date(2027, 5, 1) })).toEqual(
      date(2028, 6, 1),
    );
  });

  it('skips the occurrences already over when the Task is done late', () => {
    const weekly = recurrence('FREQ=WEEKLY', date(2027, 3, 1));
    expect(nextDueAfterDone(weekly, { due: date(2027, 3, 1), today: date(2027, 3, 20) })).toEqual(
      date(2027, 3, 22),
    );
  });

  it('keeps counting from the start, so a monthly Task on the 31st comes back to the 31st', () => {
    const monthly = recurrence('FREQ=MONTHLY', date(2027, 1, 31));
    expect(nextDueAfterDone(monthly, { due: date(2027, 2, 28), today: date(2027, 2, 28) })).toEqual(
      date(2027, 3, 31),
    );
  });
});
