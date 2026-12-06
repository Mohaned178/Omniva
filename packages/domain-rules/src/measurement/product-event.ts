/**
 * The Product events Omniva records (GLOSSARY.md, Product event), named for what the M8 success
 * criteria need (spec, Measurement). Each carries fixed names and random ids only.
 */
export const PRODUCT_EVENT_NAMES = [
  'signed-up',
  'first-session-started',
  'first-session-ended',
  'starting-point-chosen',
  'record-added',
  'reminder-set',
  'link-added',
  'link-removed',
  'save',
  'capture-added',
  'identity-document-uploaded',
  'active-in-month',
] as const;
export type ProductEventName = (typeof PRODUCT_EVENT_NAMES)[number];

/** How a Capture came in: through the app, or forwarded by email. */
export const CAPTURE_CHANNELS = ['app', 'email'] as const;
export type CaptureChannel = (typeof CAPTURE_CHANNELS)[number];

/** A Product event as it was recorded. */
export interface RecordedProductEvent {
  readonly name: ProductEventName;
  readonly occurredAt: Date;
  /** The user it was by; null for one kept on no one, such as the Starting point chosen. */
  readonly userId: string | null;
  /** The record it was about. An event goes with its record, so its record is still kept. */
  readonly recordId: string | null;
  /** The record at a link's other end, also still kept. */
  readonly otherRecordId: string | null;
  /** A fixed name that tells it apart, such as a capture's channel. */
  readonly detail: string | null;
}
