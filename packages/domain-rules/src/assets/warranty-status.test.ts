import { describe, expect, it } from 'vitest';
import { warrantyStatusOf } from './warranty-status.js';

const TODAY = { year: 2026, month: 12, day: 1 } as const;
const exact = (year: number, month: number, day: number) =>
  ({ precision: 'exact', day: { year, month, day } }) as const;
const month = (year: number, monthNumber: number) =>
  ({ precision: 'month', day: { year, month: monthNumber, day: 1 } }) as const;

describe('warranty status of an Item', () => {
  it('is under warranty until the day the warranty ends, that day included', () => {
    expect(
      warrantyStatusOf({
        today: TODAY,
        warrantyEndsOn: exact(2027, 3, 15),
        lifecycleState: 'owned',
      }),
    ).toEqual({ status: 'under_warranty', endsOn: exact(2027, 3, 15) });
    expect(
      warrantyStatusOf({
        today: TODAY,
        warrantyEndsOn: exact(2026, 12, 1),
        lifecycleState: 'owned',
      }),
    ).toEqual({ status: 'under_warranty', endsOn: exact(2026, 12, 1) });
  });

  it('is past warranty once the day after the end has come', () => {
    expect(
      warrantyStatusOf({
        today: TODAY,
        warrantyEndsOn: exact(2026, 11, 30),
        lifecycleState: 'owned',
      }),
    ).toEqual({ status: 'past_warranty', endsOn: exact(2026, 11, 30) });
  });

  it('keeps a month-only end under warranty until its whole month has passed', () => {
    expect(
      warrantyStatusOf({ today: TODAY, warrantyEndsOn: month(2026, 12), lifecycleState: 'owned' }),
    ).toEqual({ status: 'under_warranty', endsOn: month(2026, 12) });
    expect(
      warrantyStatusOf({ today: TODAY, warrantyEndsOn: month(2026, 11), lifecycleState: 'owned' }),
    ).toEqual({ status: 'past_warranty', endsOn: month(2026, 11) });
  });

  it('says nothing is recorded when the warranty end is missing or never given', () => {
    expect(
      warrantyStatusOf({ today: TODAY, warrantyEndsOn: undefined, lifecycleState: 'owned' }),
    ).toEqual({ status: 'not_recorded' });
  });

  it('ends with the Item once it is disposed, whatever the date says', () => {
    expect(
      warrantyStatusOf({
        today: TODAY,
        warrantyEndsOn: exact(2027, 3, 15),
        lifecycleState: 'disposed',
      }),
    ).toEqual({ status: 'ended_with_item' });
    expect(
      warrantyStatusOf({ today: TODAY, warrantyEndsOn: undefined, lifecycleState: 'disposed' }),
    ).toEqual({ status: 'ended_with_item' });
  });
});
