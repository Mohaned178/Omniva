import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { dayNumberOf } from '../calendar/day-number.js';
import { longestReminderLead } from './longest-reminder-lead.js';
import { occurrenceAt } from './occurrences.js';
import { RECURRENCE_FREQUENCIES } from './recurrence-rule.js';

const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

describe('the longest reminder lead a recurrence allows', () => {
  it('is a day short of the shortest cycle', () => {
    expect(longestReminderLead({ frequency: 'daily', interval: 1 })).toBe(0);
    expect(longestReminderLead({ frequency: 'weekly', interval: 1 })).toBe(6);
    // February: 31 January to 28 February is only 28 days.
    expect(longestReminderLead({ frequency: 'monthly', interval: 1 })).toBe(27);
    // A common year, even for a 29 February anniversary that falls on 28 February.
    expect(longestReminderLead({ frequency: 'yearly', interval: 1 })).toBe(364);
  });

  it('lets every reminder come after the occurrence before the one it is for', () => {
    fc.assert(
      fc.property(
        fc.record({
          frequency: fc.constantFrom(...RECURRENCE_FREQUENCIES),
          interval: fc.integer({ min: 1, max: 24 }),
        }),
        fc
          .record({
            year: fc.integer({ min: 1990, max: 2090 }),
            month: fc.integer({ min: 1, max: 12 }),
            dayOffset: fc.integer({ min: 0, max: 30 }),
          })
          .map(({ year, month, dayOffset }) => ({
            year,
            month,
            day: 1 + (dayOffset % daysInMonth(year, month)),
          })),
        fc.integer({ min: 0, max: 100 }),
        (rule, startsOn, index) => {
          const recurrence = { rule, startsOn };
          const gap =
            dayNumberOf(occurrenceAt(recurrence, index + 1)) -
            dayNumberOf(occurrenceAt(recurrence, index));

          expect(longestReminderLead(rule)).toBeLessThan(gap);
        },
      ),
    );
  });
});
