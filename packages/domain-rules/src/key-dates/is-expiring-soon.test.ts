import { describe, expect, it } from 'vitest';
import { EXPIRING_SOON_DAYS, isExpiringSoon } from './is-expiring-soon.js';

const TODAY = { year: 2027, month: 3, day: 1 } as const;
const exact = (year: number, month: number, day: number) =>
  ({ precision: 'exact', day: { year, month, day } }) as const;
const month = (year: number, monthNumber: number) =>
  ({ precision: 'month', day: { year, month: monthNumber, day: 1 } }) as const;

describe('isExpiringSoon', () => {
  it('is true from the day itself to the last day of the window', () => {
    expect(isExpiringSoon(TODAY, exact(2027, 3, 1))).toBe(true);
    expect(isExpiringSoon(TODAY, exact(2027, 5, 30))).toBe(true);
    expect(EXPIRING_SOON_DAYS).toBe(90);
  });

  it('is false once the day has passed, and beyond the window', () => {
    expect(isExpiringSoon(TODAY, exact(2027, 2, 28))).toBe(false);
    expect(isExpiringSoon(TODAY, exact(2027, 5, 31))).toBe(false);
  });

  it('keeps a month-only date soon until its whole month has passed', () => {
    expect(isExpiringSoon(TODAY, month(2027, 3))).toBe(true);
    expect(isExpiringSoon(TODAY, month(2027, 2))).toBe(false);
    expect(isExpiringSoon(TODAY, month(2027, 5))).toBe(true);
    expect(isExpiringSoon(TODAY, month(2027, 6))).toBe(false);
  });
});
