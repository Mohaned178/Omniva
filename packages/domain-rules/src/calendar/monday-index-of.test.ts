import { describe, expect, it } from 'vitest';
import { mondayIndexOf } from './monday-index-of.js';

describe('mondayIndexOf', () => {
  it('counts Monday as 0 and Sunday as 6', () => {
    expect(mondayIndexOf({ year: 2026, month: 12, day: 7 })).toBe(0); // Monday
    expect(mondayIndexOf({ year: 2026, month: 12, day: 9 })).toBe(2); // Wednesday
    expect(mondayIndexOf({ year: 2026, month: 12, day: 12 })).toBe(5); // Saturday
    expect(mondayIndexOf({ year: 2026, month: 12, day: 13 })).toBe(6); // Sunday
  });

  it('is right before 1970 and on leap days', () => {
    expect(mondayIndexOf({ year: 1969, month: 12, day: 31 })).toBe(2); // a Wednesday
    expect(mondayIndexOf({ year: 2028, month: 2, day: 29 })).toBe(1); // a Tuesday
  });
});
