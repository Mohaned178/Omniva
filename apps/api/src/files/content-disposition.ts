import type { FileDisposition } from '@omniva/schemas';

/**
 * The Content-Disposition header for a file: `filename*` carries any name in UTF-8; the plain
 * `filename` is the ASCII fallback.
 */
export function contentDispositionOf(disposition: FileDisposition, fileName: string): string {
  const asciiName = fileName.replace(/[^\x20-\x7e]|["\\%]/g, '_');
  return `${disposition}; filename="${asciiName}"; filename*=UTF-8''${extendedValueOf(fileName)}`;
}

/**
 * The name percent-encoded as RFC 8187 asks. `encodeURIComponent` leaves `'`, `(`, `)` and `*`
 * as they are, and a `'` ends the charset and language parts of the value.
 */
function extendedValueOf(fileName: string): string {
  return encodeURIComponent(fileName).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
