import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { convertMoney, type ExchangeRate } from './convert-money.js';

const rate = (from: string, to: string, value: number): ExchangeRate => ({
  from,
  to,
  rate: value,
  publishedOn: '2027-03-01',
  source: 'test-provider',
});

describe('converting money into another currency', () => {
  it('converts at the rate and rounds to a whole minor unit', () => {
    // 10.00 EUR at 1.0837 USD per euro is 10.837 USD, so 10.84 USD.
    const converted = convertMoney(
      { minorUnits: 1000, currency: 'EUR' },
      rate('EUR', 'USD', 1.0837),
    );

    expect(converted.money).toEqual({ minorUnits: 1084, currency: 'USD' });
  });

  it('marks the result approximate and keeps the rate, its date and its source', () => {
    const exchange = rate('EUR', 'USD', 1.0837);

    const converted = convertMoney({ minorUnits: 1000, currency: 'EUR' }, exchange);

    expect(converted.isApproximate).toBe(true);
    expect(converted.rate).toEqual(exchange);
  });

  it('counts minor units by each currency’s own digits', () => {
    // 1,000 JPY has no minor unit below the yen; at 0.0062 EUR per yen it is 6.20 EUR.
    expect(
      convertMoney({ minorUnits: 1000, currency: 'JPY' }, rate('JPY', 'EUR', 0.0062)).money,
    ).toEqual({ minorUnits: 620, currency: 'EUR' });
    // 10.000 KWD is 100.00 EUR at ten euros to the dinar.
    expect(
      convertMoney({ minorUnits: 10_000, currency: 'KWD' }, rate('KWD', 'EUR', 10)).money,
    ).toEqual({ minorUnits: 10_000, currency: 'EUR' });
  });

  it('rounds half a minor unit away from zero', () => {
    expect(
      convertMoney({ minorUnits: 5, currency: 'EUR' }, rate('EUR', 'USD', 0.5)).money.minorUnits,
    ).toBe(3);
    expect(
      convertMoney({ minorUnits: -5, currency: 'EUR' }, rate('EUR', 'USD', 0.5)).money.minorUnits,
    ).toBe(-3);
  });

  it('refuses a rate for another pair of currencies', () => {
    expect(() =>
      convertMoney({ minorUnits: 100, currency: 'GBP' }, rate('EUR', 'USD', 1.1)),
    ).toThrow(/GBP/);
  });

  it('refuses a rate that is not a positive number', () => {
    expect(() =>
      convertMoney({ minorUnits: 100, currency: 'EUR' }, rate('EUR', 'USD', 0)),
    ).toThrow();
    expect(() =>
      convertMoney({ minorUnits: 100, currency: 'EUR' }, rate('EUR', 'USD', Number.NaN)),
    ).toThrow();
  });

  it('is off by under half a minor unit from the exact amount, for any amount and rate', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1_000_000_000, max: 1_000_000_000 }),
        fc.double({ min: 0.0001, max: 1000, noNaN: true }),
        (minorUnits, value) => {
          const { money } = convertMoney(
            { minorUnits, currency: 'EUR' },
            rate('EUR', 'USD', value),
          );
          expect(Math.abs(money.minorUnits - minorUnits * value)).toBeLessThanOrEqual(0.5 + 1e-6);
        },
      ),
    );
  });

  it('leaves an amount as it is at a rate of one between currencies with the same digits', () => {
    fc.assert(
      fc.property(fc.integer({ min: -1_000_000_000, max: 1_000_000_000 }), (minorUnits) => {
        const { money } = convertMoney({ minorUnits, currency: 'EUR' }, rate('EUR', 'USD', 1));
        expect(money.minorUnits).toBe(minorUnits);
      }),
    );
  });
});
