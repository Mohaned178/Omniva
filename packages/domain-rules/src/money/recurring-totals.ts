import type { RecurrenceRule } from '../recurrence/recurrence-rule.js';
import type { ExchangeRate } from './convert-money.js';
import type { Money } from './money.js';
import { monthlyCostOf, yearlyCostOf } from './recurring-cost.js';
import { subtotalInMainCurrency, type Subtotal } from './subtotal-in-main-currency.js';

/**
 * One thing the user is committed to (GLOSSARY.md, All recurring): what a cycle costs and how
 * the cycle repeats, either of which may not be known yet.
 */
export interface Commitment {
  readonly id: string;
  readonly cost?: Money;
  readonly rule?: RecurrenceRule;
}

export interface RecurringTotalsInput {
  readonly mainCurrency: string | null;
  /** The rates into the main currency that are known; a currency without one is not converted. */
  readonly rates: readonly ExchangeRate[];
  readonly commitments: readonly Commitment[];
}

/** An Insight (GLOSSARY.md, All recurring): the totals, and what they count and leave out. */
export interface RecurringTotals {
  readonly mainCurrency: string | null;
  readonly monthly: Subtotal;
  readonly yearly: Subtotal;
  /** Whether any amount in a `converted` total was converted, so it is only close to the real cost. */
  readonly isApproximate: boolean;
  /** The rates the conversions used, each once. */
  readonly conversions: readonly ExchangeRate[];
  /** The commitments the totals add up, in the order given. */
  readonly counted: readonly string[];
  /** The commitments left out for want of a price or a cycle, in the order given. */
  readonly notCounted: readonly string[];
}

/**
 * Adds up what each commitment costs a month and a year at its current price, as often as its
 * cycle repeats. A commitment with no price or no cycle is left out and named, never guessed.
 * Each commitment is rounded once, so the figures shown always add up to the totals.
 */
export function recurringTotals({
  mainCurrency,
  rates,
  commitments,
}: RecurringTotalsInput): RecurringTotals {
  const priced = commitments.flatMap(({ id, cost, rule }) =>
    cost === undefined || rule === undefined ? [] : [{ id, cost, rule }],
  );
  const used = new Map<string, ExchangeRate>();
  const monthly = subtotalInMainCurrency(
    mainCurrency,
    rates,
    priced.map(({ cost, rule }) => monthlyCostOf(cost, rule)),
    used,
  );
  const yearly = subtotalInMainCurrency(
    mainCurrency,
    rates,
    priced.map(({ cost, rule }) => yearlyCostOf(cost, rule)),
    used,
  );
  const countedIds = new Set(priced.map(({ id }) => id));
  return {
    mainCurrency,
    monthly,
    yearly,
    isApproximate: used.size > 0,
    conversions: [...used.values()].sort((a, b) => a.from.localeCompare(b.from)),
    counted: commitments.filter(({ id }) => countedIds.has(id)).map(({ id }) => id),
    notCounted: commitments.filter(({ id }) => !countedIds.has(id)).map(({ id }) => id),
  };
}
