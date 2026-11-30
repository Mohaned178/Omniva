import {
  lastDayOf,
  parseDateValue,
  projectedCharges,
  type CostPart,
  type DayWindow,
  type Money,
  type ProjectedCharge,
} from '@omniva/domain-rules';
import type { CalendarDate, MoneyField, RecordFields, TypeDefinition } from '@omniva/schemas';
import type { MoneyRecord } from '../../records/money-records.js';

/** The amount a money field holds with its currency, when the record has both. */
function moneyIn(
  fields: RecordFields,
  { amountField, currencyField }: MoneyField,
): Money | undefined {
  const minorUnits = fields[amountField];
  const currency = fields[currencyField];
  if (typeof minorUnits !== 'number' || typeof currency !== 'string') return undefined;
  return { minorUnits, currency };
}

/** What the user entered on a Money record: each money field of its Type that is filled in. */
export function recordedPartsOf(record: MoneyRecord, type: TypeDefinition): readonly CostPart[] {
  if (record.block !== 'money_record') return [];
  return (type.moneyFields ?? [])
    .map((field) => moneyIn(record.fields, field))
    .filter((money) => money !== undefined)
    .map((money): CostPart => ({ kind: 'recorded', recordId: record.id, money }));
}

/**
 * The Money records an Obligation projects in the window (ADR 0003): one for each cycle of
 * what its Type says a cycle costs, up to the day it ends. The principal of a loan, or any
 * other money field, is not a cycle's cost and is never projected.
 */
export function projectedChargesOf(
  record: MoneyRecord,
  type: TypeDefinition,
  window: DayWindow,
): readonly ProjectedCharge[] {
  const { cycleCost } = type;
  if (record.block !== 'obligation' || cycleCost === undefined) return [];
  const field = type.moneyFields?.find(({ amountField }) => amountField === cycleCost.amountField);
  const endsOnText =
    cycleCost.endsOnField === undefined ? undefined : record.fields[cycleCost.endsOnField];
  const endsOn = typeof endsOnText === 'string' ? lastDayOfText(endsOnText) : undefined;
  const keyDate = record.repeatingKeyDate;
  const cost = field === undefined ? undefined : moneyIn(record.fields, field);
  return projectedCharges(
    {
      ...(record.lifecycleState !== null && { lifecycleState: record.lifecycleState }),
      ...(cost !== undefined && { cost }),
      ...(keyDate?.date !== undefined && { nextOn: keyDate.date.day }),
      ...(keyDate?.recurrence !== undefined && { recurrence: keyDate.recurrence }),
      ...(endsOn !== undefined && { endsOn }),
    },
    window,
  );
}

/** The last day a date as written allows: the day itself, or the end of a month-only date's month. */
function lastDayOfText(text: string): CalendarDate | undefined {
  const value = parseDateValue(text);
  switch (value?.precision) {
    case 'exact':
      return value.date;
    case 'month':
      return lastDayOf({
        precision: 'month',
        day: { year: value.year, month: value.month, day: 1 },
      });
    case 'missing':
    case undefined:
      return undefined;
  }
}

/** Each projected cycle as an amount that adds to a cost. */
export function projectedPartsOf(
  record: MoneyRecord,
  charges: readonly ProjectedCharge[],
): readonly CostPart[] {
  return charges.map(({ on, money }): CostPart => ({
    kind: 'projected',
    recordId: record.id,
    on,
    money,
  }));
}
