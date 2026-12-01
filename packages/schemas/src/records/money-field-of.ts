import type { MoneyField, TypeDefinition } from './type-definition.js';

/** The money field of the Type whose amount is the field with this key, if there is one. */
export function moneyFieldOf(type: TypeDefinition, amountKey: string): MoneyField | undefined {
  return type.moneyFields?.find(({ amountField }) => amountField === amountKey);
}
