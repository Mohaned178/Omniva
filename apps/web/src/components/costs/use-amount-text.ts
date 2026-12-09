import { moneyFieldOf, type RecordFields, type TypeDefinition } from '@omniva/schemas';
import { useTidyMoneyFormat } from './use-money-format';

/**
 * How a record shows a money field of its Type: the amount, with the currency its record
 * holds beside it. Undefined for any other field, which the caller shows its own way.
 */
export function useAmountText() {
  const money = useTidyMoneyFormat();
  return (
    type: TypeDefinition | undefined,
    fields: RecordFields,
    key: string,
    value: string | number,
  ): string | undefined => {
    const field = type === undefined ? undefined : moneyFieldOf(type, key);
    const currency = field === undefined ? undefined : fields[field.currencyField];
    return typeof value === 'number' && typeof currency === 'string'
      ? money(value, currency)
      : undefined;
  };
}
