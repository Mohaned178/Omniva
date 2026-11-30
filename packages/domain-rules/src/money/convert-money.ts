import { minorUnitDigits } from './minor-unit-digits.js';
import type { Money } from './money.js';

/**
 * What one unit of `from` is worth in `to` (GLOSSARY.md, Exchange rate), with the day the
 * provider published it and who that was, so a converted amount can always say where it came from.
 */
export interface ExchangeRate {
  readonly from: string;
  readonly to: string;
  /** Units of `to` for one whole unit of `from`, such as 1.0837 dollars to the euro. */
  readonly rate: number;
  /** The day the provider published the rate, as `YYYY-MM-DD`, not the day it was fetched. */
  readonly publishedOn: string;
  readonly source: string;
}

/** An amount converted at an exchange rate, which is always approximate. */
export interface ConvertedMoney {
  readonly money: Money;
  readonly isApproximate: true;
  readonly rate: ExchangeRate;
}

/**
 * The amount in the rate's other currency. One multiplication and one rounding, half a minor
 * unit away from zero, so the result is within half a minor unit of the exact amount.
 */
export function convertMoney(amount: Money, rate: ExchangeRate): ConvertedMoney {
  if (amount.currency !== rate.from) {
    throw new Error(`A rate from ${rate.from} cannot convert ${amount.currency}`);
  }
  if (!Number.isFinite(rate.rate) || rate.rate <= 0) {
    throw new Error('An exchange rate is a positive number');
  }
  const digitsGained = minorUnitDigits(rate.to) - minorUnitDigits(rate.from);
  const exact = amount.minorUnits * (rate.rate * 10 ** digitsGained);
  const minorUnits = Math.sign(exact) * Math.round(Math.abs(exact));
  if (!Number.isSafeInteger(minorUnits)) throw new Error('The converted amount is too large');
  return { money: { minorUnits: minorUnits + 0, currency: rate.to }, isApproximate: true, rate };
}
