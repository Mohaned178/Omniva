/** One edit to an Obligation's price: what it was and what it became; null where it had none. */
export interface PriceEdit {
  readonly at: Date;
  readonly before: number | null;
  readonly after: number | null;
}

/** The price an Obligation had from a moment on, in minor units. */
export interface PriceSince {
  readonly since: Date;
  readonly minorUnits: number;
}

/** Today's price against the one a year ago, and how much it moved, as a percentage to one decimal. */
export interface YearOnYearChange {
  readonly from: number;
  readonly to: number;
  readonly percent: number;
}

/** What an Obligation's price has been (GLOSSARY.md, Price history). */
export interface PriceHistory {
  readonly prices: readonly PriceSince[];
  /** Left out when there is no price now, or none was in force a year ago to compare with. */
  readonly yearOnYear: YearOnYearChange | undefined;
}

/**
 * The prices an Obligation has had, read from the edits made to its price field. The first
 * price is the one the first change began from; a price that goes from nothing to something
 * is the price being set, which is not a change; taking the price away leaves it with none
 * until one is set again.
 */
export function priceHistory({
  createdAt,
  edits,
  now,
  currentMinorUnits,
}: {
  readonly createdAt: Date;
  readonly edits: readonly PriceEdit[];
  readonly now: Date;
  /** What the record holds now: its price since it was made, when no edit ever changed it. */
  readonly currentMinorUnits?: number;
}): PriceHistory {
  const prices: PriceSince[] = [];
  let current: number | undefined;
  for (const { at, before, after } of [...edits].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    if (current === undefined && before !== null) {
      prices.push({ since: createdAt, minorUnits: before });
      current = before;
    }
    if (after === null) current = undefined;
    else if (after !== current) {
      prices.push({ since: at, minorUnits: after });
      current = after;
    }
  }
  if (edits.length === 0 && currentMinorUnits !== undefined) {
    prices.push({ since: createdAt, minorUnits: currentMinorUnits });
    current = currentMinorUnits;
  }
  return { prices, yearOnYear: yearOnYearOf(prices, current, now) };
}

function yearOnYearOf(
  prices: readonly PriceSince[],
  current: number | undefined,
  now: Date,
): YearOnYearChange | undefined {
  if (current === undefined) return undefined;
  const aYearAgo = new Date(now);
  aYearAgo.setUTCFullYear(aYearAgo.getUTCFullYear() - 1);
  const then = prices.findLast(({ since }) => since.getTime() <= aYearAgo.getTime());
  if (then === undefined || then.minorUnits === 0) return undefined;
  const percent = ((current - then.minorUnits) / then.minorUnits) * 100;
  // `+ 0` turns -0, from a fall too small to show, into 0.
  return { from: then.minorUnits, to: current, percent: Math.round(percent * 10) / 10 + 0 };
}
