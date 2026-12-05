import {
  DateHintSchema,
  type Capture,
  type CaptureSuggestion,
  type LinkedRecord,
  type StoredFile,
} from '@omniva/schemas';
import type { Prisma } from '../generated/prisma/client.js';

/** The columns a Capture is shown from. */
export const STORED_CAPTURE_SELECT = {
  id: true,
  text: true,
  hintRecordId: true,
  dateHint: true,
  capturedAt: true,
  emailSender: true,
  emailSubject: true,
} as const satisfies Prisma.CaptureSelect;

export type StoredCapture = Prisma.CaptureGetPayload<{ select: typeof STORED_CAPTURE_SELECT }>;

/** A Capture as the API shows it, with the files waiting in it, the record it likely belongs with and what Omniva suggests. */
export function toCapture(
  capture: StoredCapture,
  files: readonly StoredFile[],
  hintRecord: LinkedRecord | undefined,
  suggestions: readonly CaptureSuggestion[],
): Capture {
  return {
    id: capture.id,
    text: capture.text,
    files: [...files],
    hintRecord: hintRecord ?? null,
    dateHint: DateHintSchema.nullable().parse(capture.dateHint),
    capturedAt: capture.capturedAt.toISOString(),
    email:
      capture.emailSender === null
        ? null
        : { sender: capture.emailSender, subject: capture.emailSubject ?? '' },
    suggestions: [...suggestions],
  };
}
