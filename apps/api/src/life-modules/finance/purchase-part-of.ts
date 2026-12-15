import type { CostPart } from '@omniva/domain-rules';
import type { TypeDefinition } from '@omniva/schemas';
import type { CostSubject } from '../../records/money-records.js';
import { moneyIn } from './money-in.js';

/**
 * What the record itself cost to buy, as a recorded part: the money field its Type names as its
 * purchase price, when it is filled in (GLOSSARY.md, Cost of ownership).
 */
export function purchasePartOf(
  subject: CostSubject,
  type: TypeDefinition | undefined,
): readonly CostPart[] {
  const field = type?.moneyFields?.find(
    ({ amountField }) => amountField === type.purchasePriceField,
  );
  const money = field === undefined ? undefined : moneyIn(subject.fields, field);
  return money === undefined ? [] : [{ kind: 'recorded', recordId: subject.id, money }];
}
