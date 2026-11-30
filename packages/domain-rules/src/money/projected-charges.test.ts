import { describe, expect, it } from 'vitest';
import { projectedCharges, type ChargingObligation } from './projected-charges.js';

const date = (year: number, month: number, day: number) => ({ year, month, day });
const MARCH_2027_FOR_A_YEAR_AND_A_MONTH = { from: date(2027, 3, 1), until: date(2028, 4, 1) };
const EUR = (minorUnits: number) => ({ minorUnits, currency: 'EUR' });

const MONTHLY_FROM_MARCH_15: ChargingObligation = {
  lifecycleState: 'active',
  cost: EUR(9_99),
  nextOn: date(2027, 3, 15),
  recurrence: { rule: { frequency: 'monthly', interval: 1 }, startsOn: date(2027, 3, 15) },
};

describe('the money an Obligation projects', () => {
  it('is one charge for each cycle in the window', () => {
    const charges = projectedCharges(MONTHLY_FROM_MARCH_15, MARCH_2027_FOR_A_YEAR_AND_A_MONTH);

    expect(charges).toHaveLength(13);
    expect(charges[0]).toEqual({ on: date(2027, 3, 15), money: EUR(9_99) });
    expect(charges[12]).toEqual({ on: date(2028, 3, 15), money: EUR(9_99) });
  });

  it('stops after the day the Obligation ends, which still counts', () => {
    const loan = { ...MONTHLY_FROM_MARCH_15, endsOn: date(2027, 5, 15) };

    expect(projectedCharges(loan, MARCH_2027_FOR_A_YEAR_AND_A_MONTH).map(({ on }) => on)).toEqual([
      date(2027, 3, 15),
      date(2027, 4, 15),
      date(2027, 5, 15),
    ]);
  });

  it('is one charge for a bill that does not repeat', () => {
    const bill = { lifecycleState: 'active', cost: EUR(40_00), nextOn: date(2027, 6, 1) } as const;

    expect(projectedCharges(bill, MARCH_2027_FOR_A_YEAR_AND_A_MONTH)).toEqual([
      { on: date(2027, 6, 1), money: EUR(40_00) },
    ]);
  });

  it('keeps charging while the Obligation is ending, until the user confirms it ended', () => {
    const ending = { ...MONTHLY_FROM_MARCH_15, lifecycleState: 'ending' } as const;

    expect(projectedCharges(ending, MARCH_2027_FOR_A_YEAR_AND_A_MONTH)).toHaveLength(13);
  });

  it.each(['ended', 'expired'] as const)(
    'is nothing once the Obligation is %s',
    (lifecycleState) => {
      expect(
        projectedCharges(
          { ...MONTHLY_FROM_MARCH_15, lifecycleState },
          MARCH_2027_FOR_A_YEAR_AND_A_MONTH,
        ),
      ).toEqual([]);
    },
  );

  it('is nothing when the cost or the date is not known', () => {
    const { cost: _cost, ...withoutCost } = MONTHLY_FROM_MARCH_15;
    const { nextOn: _nextOn, ...withoutDate } = MONTHLY_FROM_MARCH_15;

    expect(projectedCharges(withoutCost, MARCH_2027_FOR_A_YEAR_AND_A_MONTH)).toEqual([]);
    expect(projectedCharges(withoutDate, MARCH_2027_FOR_A_YEAR_AND_A_MONTH)).toEqual([]);
  });
});
