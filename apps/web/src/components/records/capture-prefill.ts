import type { Capture, TypeDefinition } from '@omniva/schemas';
import { previewKeyDateField } from './record-preview';

/** The longest name a record may have, so a long capture's first line still fits. */
const MAX_TITLE_LENGTH = 200;

/** What a Capture fills in before the user has typed anything. */
export interface CapturePrefill {
  readonly title?: string;
  readonly fields: Readonly<Record<string, string>>;
}

/**
 * What sorting a Capture starts the form with, so nothing is retyped: its first line as the
 * name, and the date it likely concerns in the Type's main Key date (the one that repeats, or
 * else the first). A day or a month both fit a Key date; a Type without one takes no date.
 */
export function capturePrefillOf(type: TypeDefinition, capture: Capture): CapturePrefill {
  const firstLine = capture.text?.split('\n')[0]?.trim().slice(0, MAX_TITLE_LENGTH);
  const dateField = previewKeyDateField(type);
  const isDateField = type.fields.some(({ key, kind }) => key === dateField && kind === 'date');
  return {
    ...(firstLine !== undefined && firstLine !== '' && { title: firstLine }),
    fields:
      dateField !== undefined && isDateField && capture.dateHint !== null
        ? { [dateField]: capture.dateHint }
        : {},
  };
}
