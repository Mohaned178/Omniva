import type { TypeDefinition } from './type-definition.js';

/** Whether the field holds the currency of one of the Type's amounts. */
export function isCurrencyField(type: TypeDefinition, key: string): boolean {
  return type.moneyFields?.some(({ currencyField }) => currencyField === key) === true;
}
