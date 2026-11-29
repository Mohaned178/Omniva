/** The kinds of file Omniva shows a preview of: images a browser draws and PDFs. */
export type PreviewType =
  'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp' | 'application/pdf';

/** How many leading bytes tell the kinds apart. */
export const PREVIEW_SIGNATURE_BYTES = 12;

const SIGNATURES: readonly {
  readonly type: PreviewType;
  readonly startsWith: readonly number[];
}[] = [
  { type: 'image/png', startsWith: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: 'image/jpeg', startsWith: [0xff, 0xd8, 0xff] },
  { type: 'image/gif', startsWith: [0x47, 0x49, 0x46, 0x38] },
  { type: 'application/pdf', startsWith: [0x25, 0x50, 0x44, 0x46, 0x2d] },
];

const WEBP_RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP_MARK = [0x57, 0x45, 0x42, 0x50];
const WEBP_MARK_OFFSET = 8;

function hasAt(bytes: Uint8Array, expected: readonly number[], offset = 0): boolean {
  return expected.every((byte, index) => bytes[offset + index] === byte);
}

/**
 * The previewable kind the bytes really are, or null. A preview never trusts the type the
 * uploader gave, so a page or script renamed to `.png` is never shown as an image. SVG is left
 * out on purpose: it can carry script.
 */
export function previewTypeOf(firstBytes: Uint8Array): PreviewType | null {
  const known = SIGNATURES.find(({ startsWith }) => hasAt(firstBytes, startsWith));
  if (known) return known.type;
  const isWebp = hasAt(firstBytes, WEBP_RIFF) && hasAt(firstBytes, WEBP_MARK, WEBP_MARK_OFFSET);
  return isWebp ? 'image/webp' : null;
}
