import { describe, expect, it } from 'vitest';
import { datedWeeksAhead } from './dated-weeks.js';

const TODAY = { year: 2026, month: 12, day: 8 };

describe('datedWeeksAhead', () => {
  it('has a cell for each week, all empty when nothing is dated', () => {
    expect(datedWeeksAhead(TODAY, [], 12)).toEqual(Array.from({ length: 12 }, () => 0));
  });

  it('counts dates in rolling weeks that start today', () => {
    const counts = datedWeeksAhead(
      TODAY,
      ['2026-12-08', '2026-12-14', '2026-12-15', '2027-03-01'],
      12,
    );
    expect(counts[0]).toBe(2);
    expect(counts[1]).toBe(1);
    // 1 Mar 2027 is day 83 from today: the last day of the twelfth week.
    expect(counts[11]).toBe(1);
  });

  it('leaves out days before today and after the last week', () => {
    const counts = datedWeeksAhead(TODAY, ['2026-12-07', '2027-03-02'], 12);
    expect(counts.every((count) => count === 0)).toBe(true);
  });
});
