import { describe, expect, it } from 'vitest';
import { occurrenceWindowFrom } from './occurrence-window.js';

describe('the occurrence window', () => {
  it('runs thirteen months from today, so a whole year of occurrences is always in view', () => {
    expect(occurrenceWindowFrom({ year: 2027, month: 3, day: 1 })).toEqual({
      from: { year: 2027, month: 3, day: 1 },
      until: { year: 2028, month: 4, day: 1 },
    });
  });

  it('ends on the last day of a shorter month when it starts on the 31st', () => {
    expect(occurrenceWindowFrom({ year: 2027, month: 1, day: 31 }).until).toEqual({
      year: 2028,
      month: 2,
      day: 29,
    });
  });
});
