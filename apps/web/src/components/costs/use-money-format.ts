import { minorUnitDigits } from '@omniva/domain-rules';
import type { RecordFields, TypeDefinition } from '@omniva/schemas';
import { useFormatter } from 'next-intl';

/** Writes an amount in the user's locale, in its own currency. */
export function useMoneyFormat() {
  const format = useFormatter();
  return (minorUnits: number, currency: string): string =>
    format.number(minorUnits / 10 ** minorUnitDigits(currency), { style: 'currency', currency });
}

/**
 * How a record shows a money field of its Type: the amount, with the currency its record
 * holds beside it. Undefined for any other field, which the caller shows its own way.
 */
export function useAmountText() {
  const money = useMoneyFormat();
  return (
    type: TypeDefinition | undefined,
    fields: RecordFields,
    key: string,
    value: string | number,
  ): string | undefined => {
    const field = type?.moneyFields?.find(({ amountField }) => amountField === key);
    const currency = field === undefined ? undefined : fields[field.currencyField];
    return typeof value === 'number' && typeof currency === 'string'
      ? money(value, currency)
      : undefined;
  };
}
