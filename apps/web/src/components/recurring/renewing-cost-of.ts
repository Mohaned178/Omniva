import { moneyFieldOf, type MoneyField, type TypeDefinition } from '@omniva/schemas';

/**
 * The money field that holds what one cycle of a renewing commitment costs, as its Type says
 * (`cycleCost`); undefined for a Type that is not an Obligation with a price per cycle.
 */
export function renewingCostOf(type: TypeDefinition): MoneyField | undefined {
  if (type.block !== 'obligation' || type.cycleCost === undefined) return undefined;
  return moneyFieldOf(type, type.cycleCost.amountField);
}
