import { z } from 'zod';
import { RecordIdSchema } from '../records/record-id.js';
import { RecordTitleSchema } from '../records/record-title.js';

/** A record a Trip check names, as far as the user needs to recognise and open it. */
export const TripCheckRecordSchema = z
  .object({ id: RecordIdSchema, title: RecordTitleSchema })
  .meta({ id: 'TripCheckRecord' });

/** Where a Trip is by date (GLOSSARY.md, Trip); `undated` until it has both days. */
export const TripStatusSchema = z
  .enum(['upcoming', 'in_progress', 'past', 'undated'])
  .meta({ id: 'TripStatus' });

/**
 * What the Identity document check says of one Traveller: `valid` only when a document surely
 * lasts, `cannot_tell` when a date is missing or only a month, never a guess.
 */
export const TripDocumentCheckSchema = z
  .object({
    outcome: z.enum(['valid', 'expires_too_soon', 'cannot_tell', 'no_document']),
    /** The day the document must be valid through; null while the Trip has no end day. */
    requiredThrough: z.iso.date().nullable(),
    /** The document the answer rests on; null when the Traveller has none. */
    document: TripCheckRecordSchema.nullable(),
  })
  .meta({ id: 'TripDocumentCheck' });

/** What the insurance check says of one Traveller; "none found" is about what Omniva holds. */
export const TripInsuranceCheckSchema = z
  .object({
    outcome: z.enum(['covered', 'cannot_tell', 'none_found']),
    /** The policy that covers the Traveller for the Trip dates, when `covered`. */
    policy: TripCheckRecordSchema.nullable(),
  })
  .meta({ id: 'TripInsuranceCheck' });

export const TravellerChecksSchema = z
  .object({
    person: TripCheckRecordSchema,
    identityDocument: TripDocumentCheckSchema,
    insurance: TripInsuranceCheckSchema,
  })
  .meta({ id: 'TravellerChecks' });

/**
 * The Trip checks (GLOSSARY.md): computed by rules from the Trip and its Links when asked and
 * never stored. Omniva never states entry requirements; the web app always asks the user to
 * check them for `destination`.
 */
export const TripChecksSchema = z
  .object({
    status: TripStatusSchema,
    destination: z.string().nullable(),
    /** How many months after the Trip an Identity document must still be valid. */
    marginMonths: z.number().int().nonnegative(),
    /** The day documents must be valid through: the end of the Trip plus the margin; null while it has no end day. */
    documentsValidUntil: z.iso.date().nullable(),
    travellers: z.array(TravellerChecksSchema),
  })
  .meta({ id: 'TripChecks' });
export type TripChecks = z.infer<typeof TripChecksSchema>;
