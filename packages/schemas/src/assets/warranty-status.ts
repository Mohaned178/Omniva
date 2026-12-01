import { z } from 'zod';

/**
 * Whether an Item is under warranty today (GLOSSARY.md, Warranty status). `endsOn` is the date
 * the warranty ends as the record holds it: a day, or a month alone when that is all the user knew.
 */
export const WarrantyStatusSchema = z
  .discriminatedUnion('status', [
    z.object({ status: z.literal('under_warranty'), endsOn: z.string() }),
    z.object({ status: z.literal('past_warranty'), endsOn: z.string() }),
    z.object({ status: z.literal('not_recorded') }),
    z.object({ status: z.literal('ended_with_item') }),
  ])
  .meta({ id: 'WarrantyStatus' });
export type WarrantyStatus = z.infer<typeof WarrantyStatusSchema>;
