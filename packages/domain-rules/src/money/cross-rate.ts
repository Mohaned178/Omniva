import type { ExchangeRate } from './convert-money.js';

/**
 * What a provider publishes (GLOSSARY.md, Exchange rate): for each currency, what one unit of
 * the `base` currency is worth, on the day the provider published them.
 */
export interface PublishedRates {
  readonly base: string;
  /** The day the provider published the rates, as `YYYY-MM-DD`. */
  readonly date: string;
  readonly source: string;
  readonly rates: Readonly<Record<string, number>>;
}

/**
 * The rate for converting `from` into `to`, worked out through the base currency, or undefined
 * when the table lacks either currency (or they are the same, which needs no rate).
 */
export function crossRate(
  published: PublishedRates,
  from: string,
  to: string,
): ExchangeRate | undefined {
  if (from === to) return undefined;
  const perBase = (currency: string): number | undefined =>
    currency === published.base ? 1 : published.rates[currency];
  const fromPerBase = perBase(from);
  const toPerBase = perBase(to);
  if (fromPerBase === undefined || toPerBase === undefined) return undefined;
  return {
    from,
    to,
    rate: toPerBase / fromPerBase,
    publishedOn: published.date,
    source: published.source,
  };
}
