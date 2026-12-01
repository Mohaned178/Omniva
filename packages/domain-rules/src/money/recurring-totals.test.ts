import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ExchangeRate } from './convert-money.js';
import { recurringTotals, type Commitment } from './recurring-totals.js';

const money = (minorUnits: number, currency = 'EUR') => ({ minorUnits, currency });
const monthly = { frequency: 'monthly', interval: 1 } as const;
const yearly = { frequency: 'yearly', interval: 1 } as const;
const commitment = (
  id: string,
  cost?: ReturnType<typeof money>,
  rule?: Commitment['rule'],
): Commitment => ({
  id,
  ...(cost !== undefined && { cost }),
  ...(rule !== undefined && { rule }),
});
const USD_TO_EUR: ExchangeRate = {
  from: 'USD',
  to: 'EUR',
  rate: 0.9,
  publishedOn: '2027-03-01',
  source: 'test-provider',
};

describe('the totals of what a user is committed to', () => {
  it('adds each commitment by what it costs a month and a year in the main currency', () => {
    const totals = recurringTotals({
      mainCurrency: 'EUR',
      rates: [],
      commitments: [
        commitment('streaming', money(9_99), monthly),
        commitment('insurance', money(480_00), yearly),
      ],
    });

    expect(totals.monthly.converted).toEqual(money(9_99 + 40_00));
    expect(totals.yearly.converted).toEqual(money(9_99 * 12 + 480_00));
    expect(totals.isApproximate).toBe(false);
  });

  it('says which commitments it counted and which it could not, for want of a price or a cycle', () => {
    const totals = recurringTotals({
      mainCurrency: 'EUR',
      rates: [],
      commitments: [
        commitment('streaming', money(9_99), monthly),
        commitment('no-price', undefined, monthly),
        commitment('no-cycle', money(5_00)),
      ],
    });

    expect(totals.counted).toEqual(['streaming']);
    expect(totals.notCounted).toEqual(['no-price', 'no-cycle']);
  });

  it('converts another currency at the rate, names the rate and marks the totals approximate', () => {
    const totals = recurringTotals({
      mainCurrency: 'EUR',
      rates: [USD_TO_EUR],
      commitments: [
        commitment('home', money(10_00), monthly),
        commitment('abroad', money(10_00, 'USD'), monthly),
      ],
    });

    expect(totals.monthly.converted).toEqual(money(19_00));
    expect(totals.isApproximate).toBe(true);
    expect(totals.conversions).toEqual([USD_TO_EUR]);
  });

  it('keeps a currency with no rate apart rather than guessing', () => {
    const totals = recurringTotals({
      mainCurrency: 'EUR',
      rates: [],
      commitments: [
        commitment('home', money(10_00), monthly),
        commitment('abroad', money(10_00, 'USD'), monthly),
      ],
    });

    expect(totals.monthly.converted).toEqual(money(10_00));
    expect(totals.monthly.unconverted).toEqual([money(10_00, 'USD')]);
    expect(totals.isApproximate).toBe(false);
  });

  it('has no converted total while there is no main currency, but keeps each currency', () => {
    const totals = recurringTotals({
      mainCurrency: null,
      rates: [],
      commitments: [commitment('streaming', money(9_99), monthly)],
    });

    expect(totals.monthly.converted).toBeNull();
    expect(totals.monthly.unconverted).toEqual([money(9_99)]);
  });

  it('adds up exactly: the totals are the sum of each commitment’s own monthly and yearly cost', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            cost: fc.integer({ min: 0, max: 1_000_000 }),
            frequency: fc.constantFrom('weekly', 'monthly', 'yearly' as const),
            interval: fc.integer({ min: 1, max: 4 }),
          }),
          { maxLength: 12 },
        ),
        (rows) => {
          const commitments = rows.map(({ cost, frequency, interval }, index) =>
            commitment(`c${String(index)}`, money(cost), { frequency, interval }),
          );
          const each = commitments.map((one) =>
            recurringTotals({ mainCurrency: 'EUR', rates: [], commitments: [one] }),
          );

          const together = recurringTotals({ mainCurrency: 'EUR', rates: [], commitments });

          expect(together.monthly.converted?.minorUnits).toBe(
            each.reduce((sum, { monthly: row }) => sum + (row.converted?.minorUnits ?? 0), 0),
          );
          expect(together.yearly.converted?.minorUnits).toBe(
            each.reduce((sum, { yearly: row }) => sum + (row.converted?.minorUnits ?? 0), 0),
          );
        },
      ),
    );
  });
});
