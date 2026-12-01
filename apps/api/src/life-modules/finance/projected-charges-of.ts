import {
  lastDayOf,
  parseDateValue,
  projectedCharges,
  type DayWindow,
  type ProjectedCharge,
} from '@omniva/domain-rules';
import { moneyFieldOf, type CalendarDate, type TypeDefinition } from '@omniva/schemas';
import type { MoneyRecord } from '../../records/money-records.js';
import { moneyIn } from './money-in.js';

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
  const field = moneyFieldOf(type, cycleCost.amountField);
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
