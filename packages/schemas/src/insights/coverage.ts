import { z } from 'zod';
import { RecordIdSchema } from '../records/record-id.js';
import { RecordTitleSchema } from '../records/record-title.js';

/** A record an Inferred connection names, as far as the user needs to recognise and open it. */
export const CoverRecordSchema = z
  .object({ id: RecordIdSchema, title: RecordTitleSchema })
  .meta({ id: 'CoverRecord' });

/**
 * A policy that may cover an item, and the property it covers that the item is located at, so
 * the answer says what it rests on.
 */
export const PossibleCoverSchema = z
  .object({ policy: CoverRecordSchema, property: CoverRecordSchema })
  .meta({ id: 'PossibleCover' });

/**
 * What covers an item, as Inferred connections (GLOSSARY.md): computed by rules from Links when
 * asked and never stored. `possiblyCoveredBy` is a question for the user to check, not a fact;
 * `overlappingCover` names the policies when two or more cover the item itself.
 */
export const CoverageSchema = z
  .object({
    possiblyCoveredBy: z.array(PossibleCoverSchema),
    overlappingCover: z.array(CoverRecordSchema),
  })
  .meta({ id: 'Coverage' });
export type Coverage = z.infer<typeof CoverageSchema>;
