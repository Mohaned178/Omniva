import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  formatRecurrenceRule,
  parseRecurrenceRule,
  RECURRENCE_FREQUENCIES,
  type RecurrenceRule,
} from './recurrence-rule.js';

const rules: fc.Arbitrary<RecurrenceRule> = fc.record({
  frequency: fc.constantFrom(...RECURRENCE_FREQUENCIES),
  interval: fc.integer({ min: 1, max: 99 }),
});

describe('recurrence rules', () => {
  it('reads every so many days, weeks, months or years as iCalendar writes them', () => {
    expect(parseRecurrenceRule('FREQ=MONTHLY')).toEqual({ frequency: 'monthly', interval: 1 });
    expect(parseRecurrenceRule('FREQ=YEARLY;INTERVAL=1')).toEqual({
      frequency: 'yearly',
      interval: 1,
    });
    expect(parseRecurrenceRule('FREQ=WEEKLY;INTERVAL=2')).toEqual({
      frequency: 'weekly',
      interval: 2,
    });
    expect(parseRecurrenceRule('FREQ=DAILY;INTERVAL=10')).toEqual({
      frequency: 'daily',
      interval: 10,
    });
  });

  it('refuses what Omniva does not repeat by', () => {
    for (const text of [
      '',
      'FREQ=HOURLY',
      'FREQ=MONTHLY;COUNT=3',
      'FREQ=MONTHLY;BYMONTHDAY=31',
      'FREQ=MONTHLY;INTERVAL=0',
      'FREQ=MONTHLY;INTERVAL=100',
      'FREQ=MONTHLY;INTERVAL=01',
      'INTERVAL=2;FREQ=MONTHLY',
      'freq=monthly',
      'RRULE:FREQ=MONTHLY',
    ]) {
      expect(parseRecurrenceRule(text), text).toBeUndefined();
    }
  });

  it('writes a rule in one canonical form', () => {
    expect(formatRecurrenceRule({ frequency: 'monthly', interval: 3 })).toBe(
      'FREQ=MONTHLY;INTERVAL=3',
    );
  });

  it('reads back every rule it writes', () => {
    fc.assert(
      fc.property(rules, (rule) => {
        expect(parseRecurrenceRule(formatRecurrenceRule(rule))).toEqual(rule);
      }),
    );
  });
});
