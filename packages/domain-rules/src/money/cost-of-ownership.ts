import type { CalendarDate } from '@omniva/domain-types';
import type { ExchangeRate } from './convert-money.js';
import type { Money } from './money.js';
import { sumMoney } from './sum-money.js';
import {
  subtotalInMainCurrency,
  totalsByCurrency,
  type Subtotal,
} from './subtotal-in-main-currency.js';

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

/** A record that adds to the cost, how many of its amounts do, and what they come to. */
export interface IncludedSource {
  readonly recordId: string;
  readonly kind: CostPart['kind'];
  readonly parts: number;
  /** What this record adds, in the main currency where it can be put there. */
  readonly total: Subtotal;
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
    subtotalInMainCurrency(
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
    included: includedSources(parts, mainCurrency, rates),
  };
}

function includedSources(
  parts: readonly CostPart[],
  mainCurrency: string | null,
  rates: readonly ExchangeRate[],
): readonly IncludedSource[] {
  const grouped = new Map<string, { recordId: string; kind: CostPart['kind']; money: Money[] }>();
  for (const { kind, recordId, money } of parts) {
    const key = `${kind}:${recordId}`;
    const source = grouped.get(key) ?? { recordId, kind, money: [] };
    source.money.push(money);
    grouped.set(key, source);
  }
  return [...grouped.values()].map(({ recordId, kind, money }) => ({
    recordId,
    kind,
    parts: money.length,
    // The rates a record's own total used are already named by the whole's conversions.
    total: subtotalInMainCurrency(mainCurrency, rates, money, new Map()),
  }));
}

/**
 * The record that adds the most, by what each adds in the main currency; the first of equals.
 * What cannot be put into the main currency cannot be compared, so it is left out.
 */
export function biggestCost(included: readonly IncludedSource[]): IncludedSource | undefined {
  let biggest: IncludedSource | undefined;
  let biggestMinorUnits = 0;
  for (const source of included) {
    const minorUnits = source.total.converted?.minorUnits ?? 0;
    if (minorUnits > biggestMinorUnits) {
      biggest = source;
      biggestMinorUnits = minorUnits;
    }
  }
  return biggest;
}
