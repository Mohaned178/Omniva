import type { Money } from '@omniva/domain-rules';
import type { MoneyField, RecordFields } from '@omniva/schemas';

/** The amount a money field holds with its currency, when the record has both. */
export function moneyIn(
  fields: RecordFields,
  { amountField, currencyField }: MoneyField,
): Money | undefined {
  const minorUnits = fields[amountField];
  const currency = fields[currencyField];
  if (typeof minorUnits !== 'number' || typeof currency !== 'string') return undefined;
  return { minorUnits, currency };
}
