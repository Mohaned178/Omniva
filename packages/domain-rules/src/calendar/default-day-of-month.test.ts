import { describe, expect, it } from 'vitest';
import { defaultDayOfMonth } from './default-day-of-month.js';
import { isoDayOf } from './iso-day-of.js';

const DECEMBER = { year: 2026, month: 12 };

describe('defaultDayOfMonth', () => {
  it('is today when today is in the month shown', () => {
    const today = { year: 2026, month: 12, day: 6 };
    expect(isoDayOf(defaultDayOfMonth(DECEMBER, today, ['2026-12-14']))).toBe('2026-12-06');
  });

  it('is the first day with something on it when today is in another month', () => {
    const today = { year: 2026, month: 11, day: 20 };
    expect(isoDayOf(defaultDayOfMonth(DECEMBER, today, ['2026-12-22', '2026-12-09']))).toBe(
      '2026-12-09',
    );
  });

  it('is the 1st when the month holds nothing', () => {
    const today = { year: 2027, month: 3, day: 2 };
    expect(isoDayOf(defaultDayOfMonth(DECEMBER, today, []))).toBe('2026-12-01');
  });

  it('ignores entries outside the month', () => {
    const today = { year: 2027, month: 3, day: 2 };
    expect(isoDayOf(defaultDayOfMonth(DECEMBER, today, ['2026-11-30', '2027-01-02']))).toBe(
      '2026-12-01',
    );
  });
});
