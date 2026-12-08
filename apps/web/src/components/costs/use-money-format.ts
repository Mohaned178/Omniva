import { minorUnitDigits } from '@omniva/domain-rules';
import { useFormatter } from 'next-intl';

/** Writes an amount in the user's locale, in its own currency. */
export function useMoneyFormat() {
  const format = useFormatter();
  return (minorUnits: number, currency: string): string =>
    format.number(minorUnits / 10 ** minorUnitDigits(currency), { style: 'currency', currency });
}

/**
 * Like `useMoneyFormat`, but a whole amount drops its zero cents, as the Overview shows money
 * ("€412 expected", "€15.99"). One formatter for every amount on that page.
 */
export function useTidyMoneyFormat() {
  const format = useFormatter();
  return (minorUnits: number, currency: string): string => {
    const major = minorUnits / 10 ** minorUnitDigits(currency);
    const isWhole = Number.isInteger(major);
    return format.number(major, {
      style: 'currency',
      currency,
      ...(isWhole && { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
    });
  };
}
