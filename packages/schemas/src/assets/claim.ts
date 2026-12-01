import { z } from 'zod';
import { RecordTitleSchema } from '../records/record-title.js';

const MAX_NOTES_LENGTH = 5000;
const MAX_REFERENCE_LENGTH = 100;

/** A claim to track for an Item (GLOSSARY.md, Claim): notes, the reference number and when to follow up. */
export const TrackClaimRequestSchema = z
  .object({
    title: RecordTitleSchema,
    referenceNumber: z.string().trim().min(1).max(MAX_REFERENCE_LENGTH).optional(),
    notes: z.string().trim().min(1).max(MAX_NOTES_LENGTH).optional(),
    followUpOn: z.iso.date().optional(),
  })
  .meta({ id: 'TrackClaimRequest' });
export type TrackClaimRequest = z.infer<typeof TrackClaimRequestSchema>;
