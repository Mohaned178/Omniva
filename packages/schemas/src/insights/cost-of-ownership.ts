import { z } from 'zod';
import { CurrencyCodeSchema } from '../money/currency-code.js';
import { MoneyAmountSchema } from '../money/money-amount.js';
import { RecordIdSchema } from '../records/record-id.js';
import { RecordTitleSchema } from '../records/record-title.js';

/**
 * The rate an amount was converted at (GLOSSARY.md, Exchange rate), with the day the provider
 * published it and who that was.
 */
export const AppliedExchangeRateSchema = z
  .object({
    from: CurrencyCodeSchema,
    to: CurrencyCodeSchema,
    rate: z.number().positive().describe('Units of `to` for one whole unit of `from`'),
    publishedOn: z.iso.date(),
    source: z.string(),
  })
  .meta({ id: 'AppliedExchangeRate' });

/**
 * A total in the main currency, and what could not be put into it. `converted` is null while
 * the workspace has no main currency; `unconverted` holds each currency there was no rate for.
 */
export const MoneySubtotalSchema = z
  .object({
    converted: MoneyAmountSchema.nullable(),
    unconverted: z.array(MoneyAmountSchema),
  })
  .meta({ id: 'MoneySubtotal' });

/** A record that adds to the cost, how many of its amounts do, and what they come to. */
export const IncludedCostSchema = z
  .object({
    recordId: RecordIdSchema,
    title: RecordTitleSchema,
    kind: z.enum(['recorded', 'projected']),
    parts: z.int().positive(),
    total: MoneySubtotalSchema,
  })
  .meta({ id: 'IncludedCost' });

/**
 * A record's cost of ownership (GLOSSARY.md, Cost of ownership): what the Money records and
 * Obligations that cost it add up to. `recorded` is "so far" (the record's own purchase
 * price and the costs entered) and `projected` is "expected"; they are never added together. It
 * says what it includes, and is approximate when any part was converted.
 */
export const CostOfOwnershipSchema = z
  .object({
    mainCurrency: CurrencyCodeSchema.nullable(),
    recorded: MoneySubtotalSchema,
    projected: MoneySubtotalSchema,
    isApproximate: z.boolean(),
    conversions: z.array(AppliedExchangeRateSchema),
    included: z.array(IncludedCostSchema),
    projectedFrom: z.iso.date().describe('The first day projected cycles are counted from'),
    projectedUntil: z.iso.date().describe('The day projected cycles stop at, not included'),
  })
  .meta({ id: 'CostOfOwnership' });
export type CostOfOwnership = z.infer<typeof CostOfOwnershipSchema>;
