import { describe, expect, it } from 'vitest';
import { keyDateOccurrencesWithin } from './key-date-occurrences-within.js';

const date = (year: number, month: number, day: number) => ({ year, month, day });
const MARCH_2027_TO_APRIL_2028 = { from: date(2027, 3, 1), until: date(2028, 4, 1) };

describe('a Key date’s occurrences in a window', () => {
  it('is the date alone when it does not repeat, if it falls in the window', () => {
    expect(keyDateOccurrencesWithin({ day: date(2027, 6, 1) }, MARCH_2027_TO_APRIL_2028)).toEqual([
      date(2027, 6, 1),
    ]);
    expect(keyDateOccurrencesWithin({ day: date(2027, 2, 1) }, MARCH_2027_TO_APRIL_2028)).toEqual(
      [],
    );
  });

  it('is its next occurrence and those after it, never one before', () => {
    const renewal = {
      day: date(2027, 9, 15),
      recurrence: { rule: { frequency: 'monthly', interval: 3 }, startsOn: date(2026, 12, 15) },
    } as const;

    expect(keyDateOccurrencesWithin(renewal, MARCH_2027_TO_APRIL_2028)).toEqual([
      date(2027, 9, 15),
      date(2027, 12, 15),
      date(2028, 3, 15),
    ]);
  });

  it('starts the window’s occurrences at its first day when the date has passed', () => {
    const renewal = {
      day: date(2027, 2, 15),
      recurrence: { rule: { frequency: 'monthly', interval: 6 }, startsOn: date(2027, 2, 15) },
    } as const;

    expect(keyDateOccurrencesWithin(renewal, MARCH_2027_TO_APRIL_2028)).toEqual([
      date(2027, 8, 15),
      date(2028, 2, 15),
    ]);
  });
});
