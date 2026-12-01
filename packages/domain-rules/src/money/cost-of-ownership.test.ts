import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { costOfOwnership, type CostPart } from './cost-of-ownership.js';
import type { ExchangeRate } from './convert-money.js';

const day = { year: 2027, month: 3, day: 15 };
const money = (minorUnits: number, currency = 'EUR') => ({ minorUnits, currency });
const recorded = (recordId: string, amount: number, currency = 'EUR'): CostPart => ({
  kind: 'recorded',
  recordId,
  money: money(amount, currency),
});
const projected = (recordId: string, amount: number, currency = 'EUR'): CostPart => ({
  kind: 'projected',
  recordId,
  on: day,
  money: money(amount, currency),
});
const USD_TO_EUR: ExchangeRate = {
  from: 'USD',
  to: 'EUR',
  rate: 0.9,
  publishedOn: '2027-03-01',
  source: 'test-provider',
};

describe('the cost of ownership of a record', () => {
  it('adds recorded and projected costs in the main currency, keeping the two apart', () => {
    const cost = costOfOwnership({
      mainCurrency: 'EUR',
      rates: [],
      parts: [
        recorded('purchase', 20_000_00),
        recorded('repair', 350_00),
        projected('loan', 400_00),
      ],
    });

    expect(cost.recorded.converted).toEqual(money(20_350_00));
    expect(cost.projected.converted).toEqual(money(400_00));
    expect(cost.total.converted).toEqual(money(20_750_00));
    expect(cost.isApproximate).toBe(false);
    expect(cost.conversions).toEqual([]);
  });

  it('states what it includes: each record that adds to it, by kind, and how many amounts', () => {
    const cost = costOfOwnership({
      mainCurrency: 'EUR',
      rates: [],
      parts: [recorded('purchase', 100), projected('loan', 10), projected('loan', 10)],
    });

    expect(cost.included).toEqual([
      { recordId: 'purchase', kind: 'recorded', parts: 1 },
      { recordId: 'loan', kind: 'projected', parts: 2 },
    ]);
  });

  it('converts other currencies at the rate, marks the total approximate and names the rate', () => {
    const cost = costOfOwnership({
      mainCurrency: 'EUR',
      rates: [USD_TO_EUR],
      parts: [recorded('purchase', 1_000_00), recorded('repair', 100_00, 'USD')],
    });

    expect(cost.recorded.converted).toEqual(money(1_090_00));
    expect(cost.isApproximate).toBe(true);
    expect(cost.conversions).toEqual([USD_TO_EUR]);
  });

  it('keeps an amount it has no rate for in its own currency instead of guessing', () => {
    const cost = costOfOwnership({
      mainCurrency: 'EUR',
      rates: [],
      parts: [
        recorded('purchase', 1_000_00),
        recorded('trip', 50_00, 'GBP'),
        projected('plan', 5_00, 'GBP'),
      ],
    });

    expect(cost.recorded).toEqual({
      converted: money(1_000_00),
      unconverted: [money(50_00, 'GBP')],
    });
    expect(cost.projected.unconverted).toEqual([money(5_00, 'GBP')]);
    expect(cost.total.unconverted).toEqual([money(55_00, 'GBP')]);
    expect(cost.isApproximate).toBe(false);
  });

  it('converts nothing until a main currency is chosen, so each currency stands alone', () => {
    const cost = costOfOwnership({
      mainCurrency: null,
      rates: [],
      parts: [recorded('purchase', 1_000_00), recorded('trip', 50_00, 'GBP')],
    });

    expect(cost.mainCurrency).toBeNull();
    expect(cost.total.converted).toBeNull();
    expect(cost.total.unconverted).toEqual([money(1_000_00), money(50_00, 'GBP')]);
  });

  it('is nothing at all when nothing costs the record', () => {
    const cost = costOfOwnership({ mainCurrency: 'EUR', rates: [], parts: [] });

    expect(cost.total).toEqual({ converted: money(0), unconverted: [] });
    expect(cost.included).toEqual([]);
  });

  it('does not depend on the order the costs come in', () => {
    const amount = fc.record({
      amount: fc.integer({ min: 0, max: 1_000_000_00 }),
      currency: fc.constantFrom('EUR', 'USD', 'GBP'),
      kind: fc.constantFrom('recorded', 'projected'),
    });
    fc.assert(
      fc.property(fc.array(amount, { maxLength: 12 }), (amounts) => {
        const parts = amounts.map(({ amount: value, currency, kind }, index): CostPart =>
          kind === 'recorded'
            ? recorded(`r${String(index)}`, value, currency)
            : projected(`r${String(index)}`, value, currency),
        );
        const input = { mainCurrency: 'EUR', rates: [USD_TO_EUR] };

        const forwards = costOfOwnership({ ...input, parts });
        const backwards = costOfOwnership({ ...input, parts: [...parts].reverse() });

        expect(backwards.total).toEqual(forwards.total);
      }),
    );
  });
});
