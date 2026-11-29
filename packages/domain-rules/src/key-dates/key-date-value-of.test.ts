import { describe, expect, it } from 'vitest';
import { keyDateValueOf } from './key-date-value-of.js';

describe('a Key date’s value', () => {
  it('reads a day, a month only, or a date marked missing', () => {
    expect(keyDateValueOf('2027-03-15')).toEqual({
      precision: 'exact',
      date: { year: 2027, month: 3, day: 15 },
    });
    expect(keyDateValueOf('2027-03')).toEqual({ precision: 'month', year: 2027, month: 3 });
    expect(keyDateValueOf('missing')).toEqual({ precision: 'missing' });
  });

  it('counts a Timed Event’s start as the day it falls on in its own time zone', () => {
    expect(keyDateValueOf('2027-03-28T23:30-04:00[America/New_York]')).toEqual({
      precision: 'exact',
      date: { year: 2027, month: 3, day: 28 },
    });
  });

  it('is nothing for text that is no date', () => {
    expect(keyDateValueOf('soon')).toBeUndefined();
  });
});
