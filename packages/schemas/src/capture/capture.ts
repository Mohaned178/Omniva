import { z } from 'zod';
import { FileIdSchema } from '../files/file-id.js';
import { StoredFileSchema } from '../files/stored-file.js';
import { LinkedRecordSchema } from '../records/link.js';
import { RecordIdSchema } from '../records/record-id.js';

export const MAX_CAPTURE_TEXT_LENGTH = 5000;
export const MAX_FILES_PER_CAPTURE = 10;

export const CaptureIdSchema = z.uuid().meta({ id: 'CaptureId' });

/** A day (`2027-03-07`) or a month (`2027-03`): the date a Capture likely concerns. */
export const DateHintSchema = z
  .union([z.iso.date(), z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)])
  .meta({ id: 'DateHint' });
export type DateHint = z.infer<typeof DateHintSchema>;

/**
 * A new Capture: some text, files uploaded beforehand, or both, with the two optional hints
 * (GLOSSARY.md, Capture). Nothing but the Capture is made, whatever the hints say (ADR 0005).
 */
export const CreateCaptureRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(MAX_CAPTURE_TEXT_LENGTH).optional(),
    fileIds: z.array(FileIdSchema).max(MAX_FILES_PER_CAPTURE).optional(),
    hintRecordId: RecordIdSchema.optional(),
    dateHint: DateHintSchema.optional(),
  })
  .refine(({ text, fileIds }) => text !== undefined || (fileIds?.length ?? 0) > 0, {
    error: 'A capture needs some text or a file.',
  })
  .meta({ id: 'CreateCaptureRequest' });
export type CreateCaptureRequest = z.infer<typeof CreateCaptureRequestSchema>;

/** One Capture as the Inbox shows it. */
export const CaptureSchema = z
  .object({
    id: CaptureIdSchema,
    text: z.string().nullable(),
    files: z.array(StoredFileSchema),
    /** The record the user said it likely belongs with; null when they gave none. */
    hintRecord: LinkedRecordSchema.nullable(),
    dateHint: DateHintSchema.nullable(),
    capturedAt: z.iso.datetime(),
    /** Who forwarded it and its subject, for a Capture that arrived as a forwarded email. */
    email: z.object({ sender: z.string(), subject: z.string() }).nullable(),
  })
  .meta({ id: 'Capture' });
export type Capture = z.infer<typeof CaptureSchema>;

/** The Captures waiting to be sorted, newest first. */
export const InboxSchema = z.object({ captures: z.array(CaptureSchema) }).meta({ id: 'Inbox' });
export type Inbox = z.infer<typeof InboxSchema>;
