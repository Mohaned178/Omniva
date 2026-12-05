import type { CostPart } from '@omniva/domain-rules';
import type { TypeDefinition } from '@omniva/schemas';
import type { MoneyRecord } from '../../records/money-records.js';
import { moneyIn } from './money-in.js';

/** What the user entered on a Money record: each money field of its Type that is filled in. */
export function recordedPartsOf(record: MoneyRecord, type: TypeDefinition): readonly CostPart[] {
  if (record.block !== 'money_record') return [];
  return (type.moneyFields ?? [])
    .map((field) => moneyIn(record.fields, field))
    .filter((money) => money !== undefined)
    .map((money): CostPart => ({ kind: 'recorded', recordId: record.id, money }));
}
