import type { Money } from './money.js';

/**
 * The total of amounts that are all in `currency`, in minor units. Adding amounts of another
 * currency would give a number that means nothing, so it is refused; convert them first.
 */
export function sumMoney(currency: string, amounts: readonly Money[]): Money {
  let minorUnits = 0;
  for (const amount of amounts) {
    if (amount.currency !== currency) {
      throw new Error(`Cannot add ${amount.currency} to a total in ${currency}`);
    }
    minorUnits += amount.minorUnits;
    if (!Number.isSafeInteger(minorUnits))
      throw new Error('The total is too large to hold exactly');
  }
  return { minorUnits, currency };
}
