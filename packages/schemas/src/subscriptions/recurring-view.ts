import { z } from 'zod';
import { AppliedExchangeRateSchema, MoneySubtotalSchema } from '../insights/cost-of-ownership.js';
import { CurrencyCodeSchema } from '../money/currency-code.js';
import { MoneyAmountSchema } from '../money/money-amount.js';
import { LifeModuleSchema } from '../records/life-module.js';
import { RecordIdSchema } from '../records/record-id.js';
import { TypeKeySchema } from '../records/type-key.js';

/** How a commitment's cycle repeats: every `interval` days, weeks, months or years. */
export const RecurringCycleSchema = z
  .object({
    frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
    interval: z.int().min(1),
  })
  .meta({ id: 'RecurringCycle' });

/**
 * One commitment in All recurring (GLOSSARY.md): what a cycle costs, how it repeats, when it
 * renews next, and what it comes to a month and a year. A commitment with no price or no
 * cycle yet is listed with `isCounted` false and left out of the totals.
 */
export const RecurringItemSchema = z
  .object({
    recordId: RecordIdSchema,
    title: z.string(),
    typeKey: TypeKeySchema,
    homeModule: LifeModuleSchema,
    lifecycleState: z.enum(['active', 'ending']),
    price: MoneyAmountSchema.nullable(),
    cycle: RecurringCycleSchema.nullable(),
    nextRenewalOn: z.iso.date().nullable(),
    nextRenewalPrecision: z
      .enum(['exact', 'month'])
      .nullable()
      .describe(
        'Whether the renewal is a known day, or a month with `nextRenewalOn` its first day',
      ),
    monthly: MoneyAmountSchema.nullable(),
    yearly: MoneyAmountSchema.nullable(),
    isCounted: z.boolean(),
  })
  .meta({ id: 'RecurringItem' });
export type RecurringItem = z.infer<typeof RecurringItemSchema>;

/** What the commitments of one area come to. */
export const RecurringAreaTotalsSchema = z
  .object({
    homeModule: LifeModuleSchema,
    monthly: MoneySubtotalSchema,
    yearly: MoneySubtotalSchema,
  })
  .meta({ id: 'RecurringAreaTotals' });

/**
 * Everything the user is committed to, across modules (GLOSSARY.md, All recurring): the
 * commitments soonest renewal first with the undated last, and what they add up to a month and
 * a year in the main currency, approximate whenever an amount was converted.
 */
export const RecurringViewSchema = z
  .object({
    mainCurrency: CurrencyCodeSchema.nullable(),
    items: z.array(RecurringItemSchema),
    monthly: MoneySubtotalSchema,
    yearly: MoneySubtotalSchema,
    byArea: z.array(RecurringAreaTotalsSchema),
    isApproximate: z.boolean(),
    conversions: z.array(AppliedExchangeRateSchema),
  })
  .meta({ id: 'RecurringView' });
export type RecurringView = z.infer<typeof RecurringViewSchema>;
