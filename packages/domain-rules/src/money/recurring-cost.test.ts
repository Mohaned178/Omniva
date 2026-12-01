import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { monthlyCostOf, yearlyCostOf } from './recurring-cost.js';

const eur = (minorUnits: number) => ({ minorUnits, currency: 'EUR' });
const every = (frequency: 'daily' | 'weekly' | 'monthly' | 'yearly', interval = 1) => ({
  frequency,
  interval,
});

describe('what a commitment costs each year and each month', () => {
  it.each([
    ['every day', every('daily'), 365_00],
    ['every week', every('weekly'), 52_00],
    ['every month', every('monthly'), 12_00],
    ['every year', every('yearly'), 1_00],
    ['every second month', every('monthly', 2), 6_00],
    ['every quarter', every('monthly', 3), 4_00],
    ['every two years', every('yearly', 2), 50],
  ])('counts a cycle %s as many times as the cycle repeats in a year', (_, rule, yearly) => {
    expect(yearlyCostOf(eur(1_00), rule)).toEqual(eur(yearly));
  });

  it('spreads a yearly price over twelve months', () => {
    expect(monthlyCostOf(eur(120_00), every('yearly'))).toEqual(eur(10_00));
  });

  it('is the price itself for a monthly cycle', () => {
    expect(monthlyCostOf(eur(9_99), every('monthly'))).toEqual(eur(9_99));
  });

  it('rounds to a whole minor unit once, half away from zero', () => {
    // 1.00 a week is 52.00 a year, which is 4.3333… a month.
    expect(monthlyCostOf(eur(1_00), every('weekly'))).toEqual(eur(4_33));
    // 0.06 a year is exactly half a cent a month.
    expect(monthlyCostOf(eur(6), every('yearly'))).toEqual(eur(1));
  });

  it('keeps the currency of the price', () => {
    expect(yearlyCostOf({ minorUnits: 5_00, currency: 'JPY' }, every('yearly')).currency).toBe(
      'JPY',
    );
  });

  it('is never more than half a minor unit from the exact amount', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.constantFrom('daily', 'weekly', 'monthly', 'yearly' as const),
        fc.integer({ min: 1, max: 99 }),
        (minorUnits, frequency, interval) => {
          const perYear = { daily: 365, weekly: 52, monthly: 12, yearly: 1 }[frequency];
          const exact = (minorUnits * perYear) / interval;

          const yearly = yearlyCostOf(eur(minorUnits), every(frequency, interval)).minorUnits;
          const monthly = monthlyCostOf(eur(minorUnits), every(frequency, interval)).minorUnits;

          expect(Math.abs(yearly - exact)).toBeLessThanOrEqual(0.5 + 1e-6);
          expect(Math.abs(monthly - exact / 12)).toBeLessThanOrEqual(0.5 + 1e-6);
        },
      ),
    );
  });
});
