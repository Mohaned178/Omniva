import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { biggestCost, costOfOwnership, type CostPart } from './cost-of-ownership.js';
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
    expect(cost).not.toHaveProperty('total');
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
      expect.objectContaining({ recordId: 'purchase', kind: 'recorded', parts: 1 }),
      expect.objectContaining({ recordId: 'loan', kind: 'projected', parts: 2 }),
    ]);
  });

  it('says what each record adds, in the main currency, so the biggest can be told', () => {
    const cost = costOfOwnership({
      mainCurrency: 'EUR',
      rates: [USD_TO_EUR],
      parts: [
        recorded('flights', 320_00),
        recorded('hotel', 100_00, 'USD'),
        projected('train', 20_00),
        projected('train', 20_00),
        recorded('visa', 40_00, 'GBP'),
      ],
    });

    expect(cost.included.map(({ recordId, total }) => [recordId, total])).toEqual([
      ['flights', { converted: money(320_00), unconverted: [] }],
      ['hotel', { converted: money(90_00), unconverted: [] }],
      ['train', { converted: money(40_00), unconverted: [] }],
      ['visa', { converted: money(0), unconverted: [money(40_00, 'GBP')] }],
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
    expect(cost.isApproximate).toBe(false);
  });

  it('converts nothing until a main currency is chosen, so each currency stands alone', () => {
    const cost = costOfOwnership({
      mainCurrency: null,
      rates: [],
      parts: [recorded('purchase', 1_000_00), recorded('trip', 50_00, 'GBP')],
    });

    expect(cost.mainCurrency).toBeNull();
    expect(cost.recorded.converted).toBeNull();
    expect(cost.recorded.unconverted).toEqual([money(1_000_00), money(50_00, 'GBP')]);
  });

  it('is nothing at all when nothing costs the record', () => {
    const cost = costOfOwnership({ mainCurrency: 'EUR', rates: [], parts: [] });

    expect(cost.recorded).toEqual({ converted: money(0), unconverted: [] });
    expect(cost.projected).toEqual({ converted: money(0), unconverted: [] });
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

        expect(backwards.recorded).toEqual(forwards.recorded);
        expect(backwards.projected).toEqual(forwards.projected);
      }),
    );
  });
});

describe('the two figures of a record: so far and expected', () => {
  const amounts = fc.array(fc.integer({ min: 0, max: 1_000_000_00 }), { maxLength: 10 });
  const input = { mainCurrency: 'EUR', rates: [] };
  const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

  it('holds only recorded amounts in so far, however many are projected', () => {
    fc.assert(
      fc.property(amounts, amounts, (entered, cycles) => {
        const cost = costOfOwnership({
          ...input,
          parts: [
            ...entered.map((value, i) => recorded(`r${String(i)}`, value)),
            ...cycles.map((value, i) => projected(`p${String(i)}`, value)),
          ],
        });

        expect(cost.recorded.converted).toEqual(money(sum(entered)));
        expect(cost.projected.converted).toEqual(money(sum(cycles)));
      }),
    );
  });

  it('does not let an extra projected payment change what has been recorded', () => {
    fc.assert(
      fc.property(amounts, fc.integer({ min: 0, max: 1_000_000_00 }), (entered, extra) => {
        const parts = entered.map((value, i) => recorded(`r${String(i)}`, value));
        const without = costOfOwnership({ ...input, parts });
        const withPayment = costOfOwnership({
          ...input,
          parts: [...parts, projected('loan', extra)],
        });

        expect(withPayment.recorded).toEqual(without.recorded);
      }),
    );
  });
});

describe('the biggest cost of a record', () => {
  const costOf = (parts: readonly CostPart[], mainCurrency: string | null = 'EUR') =>
    costOfOwnership({ mainCurrency, rates: [USD_TO_EUR], parts });

  it('is the record that adds the most in the main currency', () => {
    const cost = costOf([
      recorded('flights', 320_00),
      recorded('hotel', 690_00),
      recorded('taxi', 30_00),
    ]);

    expect(biggestCost(cost.included)?.recordId).toBe('hotel');
  });

  it('compares what each record adds after conversion, not its figure in its own currency', () => {
    const cost = costOf([recorded('tickets', 500_00, 'USD'), recorded('hotel', 460_00)]);

    expect(biggestCost(cost.included)?.recordId).toBe('hotel');
  });

  it('is the first of those that add the same', () => {
    const cost = costOf([recorded('a', 100_00), recorded('b', 100_00)]);

    expect(biggestCost(cost.included)?.recordId).toBe('a');
  });

  it('leaves out what cannot be compared: there is no main currency, or no rate', () => {
    const noMainCurrency = costOf([recorded('a', 100_00), recorded('b', 50_00)], null);
    expect(biggestCost(noMainCurrency.included)).toBeUndefined();
    const noRate = costOf([recorded('a', 100_00, 'GBP'), recorded('b', 50_00)]);
    expect(biggestCost(noRate.included)?.recordId).toBe('b');
  });

  it('is nothing when nothing costs the record', () => {
    expect(biggestCost(costOf([]).included)).toBeUndefined();
  });
});
