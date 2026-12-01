import { minorUnitDigits } from '@omniva/domain-rules';
import { useFormatter } from 'next-intl';

/** Writes an amount in the user's locale, in its own currency. */
export function useMoneyFormat() {
  const format = useFormatter();
  return (minorUnits: number, currency: string): string =>
    format.number(minorUnits / 10 ** minorUnitDigits(currency), { style: 'currency', currency });
}
