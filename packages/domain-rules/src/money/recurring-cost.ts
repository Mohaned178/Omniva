import type { RecurrenceFrequency, RecurrenceRule } from '../recurrence/recurrence-rule.js';
import type { Money } from './money.js';

/** How many cycles of each frequency fit in a year, counting a year as 365 days. */
const CYCLES_PER_YEAR: Readonly<Record<RecurrenceFrequency, number>> = {
  daily: 365,
  weekly: 52,
  monthly: 12,
  yearly: 1,
};

const MONTHS_PER_YEAR = 12;

/** What one price costs over a year if its cycle repeats as the rule says. */
export function yearlyCostOf(cost: Money, rule: RecurrenceRule): Money {
  return costOver(cost, rule, 1);
}

/** What one price costs over an average month if its cycle repeats as the rule says. */
export function monthlyCostOf(cost: Money, rule: RecurrenceRule): Money {
  return costOver(cost, rule, MONTHS_PER_YEAR);
}

/** One multiplication and one rounding, half a minor unit away from zero. */
function costOver(cost: Money, rule: RecurrenceRule, divisor: number): Money {
  const exact = (cost.minorUnits * CYCLES_PER_YEAR[rule.frequency]) / (rule.interval * divisor);
  const minorUnits = Math.sign(exact) * Math.round(Math.abs(exact));
  if (!Number.isSafeInteger(minorUnits)) throw new Error('The cost is too large to hold exactly');
  // `+ 0` turns a -0 from rounding a tiny negative cost into 0.
  return { minorUnits: minorUnits + 0, currency: cost.currency };
}
