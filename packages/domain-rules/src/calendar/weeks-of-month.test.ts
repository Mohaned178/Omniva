import { describe, expect, it } from 'vitest';
import { isoDayOf } from './iso-day-of.js';
import { mondayIndexOf } from './monday-index-of.js';
import { weeksOfMonth } from './weeks-of-month.js';

const asIso = (weeks: ReturnType<typeof weeksOfMonth>) =>
  weeks.map((week) => week.map((day) => isoDayOf(day)));

describe('weeksOfMonth', () => {
  it('starts each week on a Monday and fills the first and last weeks from the next months', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday: five weeks.
    expect(asIso(weeksOfMonth(2026, 12))).toEqual([
      [
        '2026-11-30',
        '2026-12-01',
        '2026-12-02',
        '2026-12-03',
        '2026-12-04',
        '2026-12-05',
        '2026-12-06',
      ],
      [
        '2026-12-07',
        '2026-12-08',
        '2026-12-09',
        '2026-12-10',
        '2026-12-11',
        '2026-12-12',
        '2026-12-13',
      ],
      [
        '2026-12-14',
        '2026-12-15',
        '2026-12-16',
        '2026-12-17',
        '2026-12-18',
        '2026-12-19',
        '2026-12-20',
      ],
      [
        '2026-12-21',
        '2026-12-22',
        '2026-12-23',
        '2026-12-24',
        '2026-12-25',
        '2026-12-26',
        '2026-12-27',
      ],
      [
        '2026-12-28',
        '2026-12-29',
        '2026-12-30',
        '2026-12-31',
        '2027-01-01',
        '2027-01-02',
        '2027-01-03',
      ],
    ]);
  });

  it('needs six weeks for a 31-day month that starts on a Sunday', () => {
    // August 2027 starts on a Sunday.
    const weeks = weeksOfMonth(2027, 8);
    expect(weeks).toHaveLength(6);
    expect(isoDayOf(weeks[0]?.[0] ?? { year: 0, month: 1, day: 1 })).toBe('2027-07-26');
    expect(isoDayOf(weeks[5]?.[6] ?? { year: 0, month: 1, day: 1 })).toBe('2027-09-05');
  });

  it('needs only four weeks for a February of 28 days that starts on a Monday', () => {
    // February 2027 starts on a Monday.
    const weeks = weeksOfMonth(2027, 2);
    expect(weeks).toHaveLength(4);
    expect(isoDayOf(weeks[0]?.[0] ?? { year: 0, month: 1, day: 1 })).toBe('2027-02-01');
    expect(isoDayOf(weeks[3]?.[6] ?? { year: 0, month: 1, day: 1 })).toBe('2027-02-28');
  });

  it('includes the 29th of a leap February', () => {
    const days = weeksOfMonth(2028, 2).flat();
    expect(days.some(({ month, day }) => month === 2 && day === 29)).toBe(true);
  });

  it('crosses the year at both ends', () => {
    const january = weeksOfMonth(2027, 1);
    expect(isoDayOf(january[0]?.[0] ?? { year: 0, month: 1, day: 1 })).toBe('2026-12-28');
    const december = weeksOfMonth(2026, 12);
    expect(isoDayOf(december[4]?.[6] ?? { year: 0, month: 1, day: 1 })).toBe('2027-01-03');
  });

  it('always gives whole weeks that run Monday to Sunday and hold every day of the month', () => {
    for (let year = 2024; year <= 2030; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        const weeks = weeksOfMonth(year, month);
        for (const week of weeks) {
          expect(week).toHaveLength(7);
          expect(week.map((day) => mondayIndexOf(day))).toEqual([0, 1, 2, 3, 4, 5, 6]);
        }
        const inMonth = weeks.flat().filter((day) => day.month === month);
        expect(inMonth).toHaveLength(new Date(Date.UTC(year, month, 0)).getUTCDate());
      }
    }
  });

  it('rejects a month that is not 1 to 12', () => {
    expect(() => weeksOfMonth(2026, 13)).toThrow(RangeError);
    expect(() => weeksOfMonth(2026, 0)).toThrow(RangeError);
  });
});
