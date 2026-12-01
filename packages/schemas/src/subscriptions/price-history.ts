import { z } from 'zod';
import { CurrencyCodeSchema } from '../money/currency-code.js';
import { MoneyAmountSchema } from '../money/money-amount.js';

/** The price an Obligation had from a moment on: the day the user recorded it. */
export const PriceSinceSchema = z
  .object({ since: z.iso.datetime(), amount: MoneyAmountSchema })
  .meta({ id: 'PriceSince' });

/** Today's price against the one a year ago, and how far it moved, as a percentage. */
export const YearOnYearChangeSchema = z
  .object({ from: MoneyAmountSchema, to: MoneyAmountSchema, percent: z.number() })
  .meta({ id: 'YearOnYearChange' });

/**
 * An Obligation's price history (GLOSSARY.md), oldest first, read from the record's own
 * history. `currency` is null while it has never had a price; `yearOnYear` is null when there
 * is no price now or none was known a year ago.
 */
export const PriceHistorySchema = z
  .object({
    currency: CurrencyCodeSchema.nullable(),
    prices: z.array(PriceSinceSchema),
    yearOnYear: YearOnYearChangeSchema.nullable(),
  })
  .meta({ id: 'PriceHistory' });
export type PriceHistory = z.infer<typeof PriceHistorySchema>;
