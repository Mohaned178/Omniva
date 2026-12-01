import { z } from 'zod';
import { MoneyAmountSchema } from '../money/money-amount.js';
import { RecordIdSchema } from '../records/record-id.js';
import { LifecycleStateSchema } from '../records/lifecycle-state.js';
import { RecordSchema } from '../records/record.js';
import { TypeKeySchema } from '../records/type-key.js';

/** How an Item left its owner's hands (GLOSSARY.md, Disposal). */
export const DISPOSAL_METHODS = ['sold', 'given_away', 'discarded'] as const;
export const DisposalMethodSchema = z.enum(DISPOSAL_METHODS).meta({ id: 'DisposalMethod' });
export type DisposalMethod = z.infer<typeof DisposalMethodSchema>;

/** The user disposing of an Item: how, when (today if left out) and, if sold, for how much. */
export const DisposeRequestSchema = z
  .object({
    how: DisposalMethodSchema,
    disposedOn: z.iso.date().optional(),
    salePrice: MoneyAmountSchema.optional(),
  })
  .refine(({ how, salePrice }) => salePrice === undefined || how === 'sold', {
    error: 'Only an Item that was sold has a sale price',
    path: ['salePrice'],
  })
  .meta({ id: 'DisposeRequest' });
export type DisposeRequest = z.infer<typeof DisposeRequestSchema>;

/** What the user said about disposing of the Item. */
export const DisposalSchema = z
  .object({
    how: DisposalMethodSchema,
    disposedOn: z.iso.date(),
    salePrice: MoneyAmountSchema.nullable(),
  })
  .meta({ id: 'Disposal' });
export type Disposal = z.infer<typeof DisposalSchema>;

/** A linked Obligation Omniva still has to ask the user about: has it really ended? */
export const ObligationToAskAboutSchema = z
  .object({
    id: RecordIdSchema,
    title: z.string(),
    typeKey: TypeKeySchema,
    lifecycleState: LifecycleStateSchema,
  })
  .meta({ id: 'ObligationToAskAbout' });
export type ObligationToAskAbout = z.infer<typeof ObligationToAskAboutSchema>;

/**
 * Where an Item's disposal stands: what the user said, or null while the Item is owned, and
 * each linked Obligation not yet confirmed ended. Those stay as they were until the user says.
 */
export const DisposalStateSchema = z
  .object({
    disposal: DisposalSchema.nullable(),
    toAskAbout: z.array(ObligationToAskAboutSchema),
  })
  .meta({ id: 'DisposalState' });
export type DisposalState = z.infer<typeof DisposalStateSchema>;

/** An Item disposed of, with the Obligations to ask about next. */
export const DisposedSchema = z
  .object({
    record: RecordSchema,
    disposal: DisposalSchema,
    toAskAbout: z.array(ObligationToAskAboutSchema),
  })
  .meta({ id: 'Disposed' });
export type Disposed = z.infer<typeof DisposedSchema>;
