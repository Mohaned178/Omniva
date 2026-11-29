import { describe, expect, it } from 'vitest';
import { isEarlierOccurrence } from './is-earlier-occurrence.js';

const date = (year: number, month: number, day: number) => ({ year, month, day });
const MONTHLY_FROM_31_JANUARY = {
  rule: { frequency: 'monthly', interval: 1 },
  startsOn: date(2027, 1, 31),
} as const;

describe('an earlier occurrence of a recurring Key date', () => {
  it('is one of its days before the one it is on now', () => {
    expect(isEarlierOccurrence(MONTHLY_FROM_31_JANUARY, date(2027, 4, 30), date(2027, 2, 28))).toBe(
      true,
    );
  });

  it('is not the day it is on now, a later one, or a day that is no occurrence', () => {
    const now = date(2027, 4, 30);

    expect(isEarlierOccurrence(MONTHLY_FROM_31_JANUARY, now, now)).toBe(false);
    expect(isEarlierOccurrence(MONTHLY_FROM_31_JANUARY, now, date(2027, 5, 31))).toBe(false);
    expect(isEarlierOccurrence(MONTHLY_FROM_31_JANUARY, now, date(2027, 2, 27))).toBe(false);
  });
});
