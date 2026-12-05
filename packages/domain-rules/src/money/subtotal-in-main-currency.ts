import { convertMoney, type ExchangeRate } from './convert-money.js';
import type { Money } from './money.js';
import { sumMoney } from './sum-money.js';

/**
 * A total in the main currency, and what could not be put into it: the amounts of the
 * currencies there was no rate for, each currency's amounts added up on their own.
 * `converted` is null while the workspace has no main currency.
 */
export interface Subtotal {
  readonly converted: Money | null;
  readonly unconverted: readonly Money[];
}

/**
 * Adds amounts up by currency and converts each currency's total into the main currency once,
 * so rounding happens once per currency. Each rate used is noted in `used`, so the caller can
 * say what its figures were converted at.
 */
export function subtotalInMainCurrency(
  mainCurrency: string | null,
  rates: readonly ExchangeRate[],
  amounts: readonly Money[],
  used: Map<string, ExchangeRate>,
): Subtotal {
  const byCurrency = totalsByCurrency(amounts);
  if (mainCurrency === null) return { converted: null, unconverted: byCurrency };
  const converted: Money[] = [];
  const unconverted: Money[] = [];
  for (const total of byCurrency) {
    const rate = rates.find(({ from, to }) => from === total.currency && to === mainCurrency);
    if (total.currency === mainCurrency) converted.push(total);
    else if (rate === undefined) unconverted.push(total);
    else {
      converted.push(convertMoney(total, rate).money);
      used.set(rate.from, rate);
    }
  }
  return { converted: sumMoney(mainCurrency, converted), unconverted };
}

/** Each currency's amounts added up, in order of currency code. */
export function totalsByCurrency(amounts: readonly Money[]): readonly Money[] {
  const currencies = [...new Set(amounts.map(({ currency }) => currency))].sort();
  return currencies.map((currency) =>
    sumMoney(
      currency,
      amounts.filter((amount) => amount.currency === currency),
    ),
  );
}
