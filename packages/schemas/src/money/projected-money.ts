import { z } from 'zod';
import { MoneyAmountSchema } from './money-amount.js';

/**
 * What one cycle of an Obligation is projected to cost (GLOSSARY.md, Projected money record):
 * dated by the cycle's day, never paid and never needing confirmation (ADR 0003).
 */
export const ProjectedMoneyRecordSchema = z
  .object({ on: z.iso.date(), amount: MoneyAmountSchema })
  .meta({ id: 'ProjectedMoneyRecord' });
export type ProjectedMoneyRecord = z.infer<typeof ProjectedMoneyRecordSchema>;

/** An Obligation's projected Money records in the occurrence window, soonest first. */
export const ProjectedMoneySchema = z
  .object({ projected: z.array(ProjectedMoneyRecordSchema) })
  .meta({ id: 'ProjectedMoney' });
export type ProjectedMoney = z.infer<typeof ProjectedMoneySchema>;
