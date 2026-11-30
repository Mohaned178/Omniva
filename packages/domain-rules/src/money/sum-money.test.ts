import { describe, expect, it } from 'vitest';
import { sumMoney } from './sum-money.js';

const eur = (minorUnits: number) => ({ minorUnits, currency: 'EUR' });

describe('adding up money', () => {
  it('adds amounts of one currency in minor units', () => {
    expect(sumMoney('EUR', [eur(1999), eur(1), eur(500)])).toEqual(eur(2500));
  });

  it('is nothing at all of the currency when there is nothing to add', () => {
    expect(sumMoney('EUR', [])).toEqual(eur(0));
  });

  it('refuses to add another currency to the total', () => {
    expect(() => sumMoney('EUR', [eur(100), { minorUnits: 100, currency: 'USD' }])).toThrow(/USD/);
  });

  it('refuses a total no whole number can hold exactly', () => {
    expect(() => sumMoney('EUR', [eur(Number.MAX_SAFE_INTEGER), eur(1)])).toThrow(/too large/);
  });
});
