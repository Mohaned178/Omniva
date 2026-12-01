import type { CalendarDate } from '@omniva/domain-types';
import { convertMoney, type ExchangeRate } from './convert-money.js';
import type { Money } from './money.js';
import { sumMoney } from './sum-money.js';

/**
 * One amount that adds to a record's cost: a recorded Money record the user entered, or one
 * cycle an Obligation projects, which is dated by that cycle's day (ADR 0003).
 */
export type CostPart =
  | { readonly kind: 'recorded'; readonly recordId: string; readonly money: Money }
  | {
      readonly kind: 'projected';
      readonly recordId: string;
      readonly on: CalendarDate;
      readonly money: Money;
    };

/** A record that adds to the cost, and how many of its amounts do. */
export interface IncludedSource {
  readonly recordId: string;
  readonly kind: CostPart['kind'];
  readonly parts: number;
}

/**
 * A total in the main currency, and what could not be put into it: the amounts of the
 * currencies there was no rate for, each currency's amounts added up on their own.
 * `converted` is null while the workspace has no main currency.
 */
export interface Subtotal {
  readonly converted: Money | null;
  readonly unconverted: readonly Money[];
}

/** An Insight (GLOSSARY.md, Cost of ownership): the total, and everything it says it includes. */
export interface CostOfOwnership {
  readonly mainCurrency: string | null;
  readonly recorded: Subtotal;
  readonly projected: Subtotal;
  readonly total: Subtotal;
  /** Whether any amount in `converted` was converted, so it is only close to the real cost. */
  readonly isApproximate: boolean;
  /** The rates the conversions used, each once. */
  readonly conversions: readonly ExchangeRate[];
  readonly included: readonly IncludedSource[];
}

export interface CostOfOwnershipInput {
  readonly mainCurrency: string | null;
  /** The rates into the main currency that are known; a currency without one is not converted. */
  readonly rates: readonly ExchangeRate[];
  readonly parts: readonly CostPart[];
}

/**
 * Adds up what a record costs. Each currency's amounts are added first and converted once, so
 * rounding happens once per currency; the total is the recorded and projected totals added, so
 * the figures shown always add up.
 */
export function costOfOwnership({
  mainCurrency,
  rates,
  parts,
}: CostOfOwnershipInput): CostOfOwnership {
  const used = new Map<string, ExchangeRate>();
  const subtotalOf = (kind: CostPart['kind']): Subtotal =>
    subtotal(
      mainCurrency,
      rates,
      parts.filter((part) => part.kind === kind).map(({ money }) => money),
      used,
    );
  const recorded = subtotalOf('recorded');
  const projected = subtotalOf('projected');
  return {
    mainCurrency,
    recorded,
    projected,
    total: {
      converted:
        recorded.converted === null || projected.converted === null || mainCurrency === null
          ? null
          : sumMoney(mainCurrency, [recorded.converted, projected.converted]),
      unconverted: totalsByCurrency([...recorded.unconverted, ...projected.unconverted]),
    },
    isApproximate: used.size > 0,
    conversions: [...used.values()].sort((a, b) => a.from.localeCompare(b.from)),
    included: includedSources(parts),
  };
}

function subtotal(
  mainCurrency: string | null,
  rates: readonly ExchangeRate[],
  amounts: readonly Money[],
  used: Map<string, ExchangeRate>,
): Subtotal {
  const byCurrency = totalsByCurrency(amounts);
  if (mainCurrency === null) return { converted: null, unconverted: byCurrency };
  const converted: Money[] = [];
  const unconverted: Money[] = [];
  for (const total of byCurrency) {
    const rate = rates.find(({ from, to }) => from === total.currency && to === mainCurrency);
    if (total.currency === mainCurrency) converted.push(total);
    else if (rate === undefined) unconverted.push(total);
    else {
      converted.push(convertMoney(total, rate).money);
      used.set(rate.from, rate);
    }
  }
  return { converted: sumMoney(mainCurrency, converted), unconverted };
}

/** Each currency's amounts added up, in order of currency code. */
function totalsByCurrency(amounts: readonly Money[]): readonly Money[] {
  const currencies = [...new Set(amounts.map(({ currency }) => currency))].sort();
  return currencies.map((currency) =>
    sumMoney(
      currency,
      amounts.filter((amount) => amount.currency === currency),
    ),
  );
}

function includedSources(parts: readonly CostPart[]): readonly IncludedSource[] {
  const sources = new Map<string, IncludedSource>();
  for (const { kind, recordId } of parts) {
    const key = `${kind}:${recordId}`;
    sources.set(key, { recordId, kind, parts: (sources.get(key)?.parts ?? 0) + 1 });
  }
  return [...sources.values()];
}
