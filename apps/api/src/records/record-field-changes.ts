import { isDeepStrictEqual } from 'node:util';
import type { ChangedValue, FieldChange, RecordView } from '@omniva/schemas';

const FIELDS_PREFIX = 'fields.';

/** What a record's history calls its Cover photo, which it names by the file's id alone (ADR 0004). */
export const COVER_FILE_CHANGE = 'coverFile';

/** What of a record its history shows before and after. */
export type ShownRecord = Pick<
  RecordView,
  'title' | 'fields' | 'tags' | 'customFields' | 'lifecycleState' | 'coverFileId'
>;

/** What of a change a record's history names without its values. */
export interface Withholding {
  /** The keys of the Type's Sensitive fields (GLOSSARY.md), whose values stay off it (ADR 0013). */
  readonly withheld: ReadonlySet<string>;
}

/**
 * What the change altered, for the record's history: its title, each field, its tags, each
 * custom field (by its label), its lifecycle state and its Cover photo, in that order, then any Sensitive field,
 * named without what it held. What it did to its reminder rules and recurrence is on the
 * timeline as the change alone.
 */
export function fieldChangesOf(
  before: ShownRecord,
  after: ShownRecord,
  { withheld }: Withholding = { withheld: new Set() },
): readonly FieldChange[] {
  const isWithheld = ({ field }: FieldChange) => withheld.has(field.slice(FIELDS_PREFIX.length));
  const fieldChanges = valueChangesOf(FIELDS_PREFIX, before.fields, after.fields);
  const changes: readonly FieldChange[] = [
    { field: 'title', before: before.title, after: after.title },
    ...fieldChanges.filter((change) => !isWithheld(change)),
    { field: 'tags', before: [...before.tags], after: [...after.tags] },
    ...valueChangesOf('customFields.', customValuesOf(before), customValuesOf(after)),
    { field: 'lifecycleState', before: before.lifecycleState, after: after.lifecycleState },
    { field: COVER_FILE_CHANGE, before: before.coverFileId, after: after.coverFileId },
  ];
  const withheldChanges = fieldChanges
    .filter(isWithheld)
    .filter((change) => !isDeepStrictEqual(change.before, change.after))
    .map(({ field }): FieldChange => ({ field, before: null, after: null, isWithheld: true }));
  return [
    ...changes.filter((change) => !isDeepStrictEqual(change.before, change.after)),
    ...withheldChanges,
  ];
}

/** Each key either side holds, before and after; null where a side does not hold it. */
function valueChangesOf(
  prefix: string,
  before: Readonly<Record<string, string | number>>,
  after: Readonly<Record<string, string | number>>,
): readonly FieldChange[] {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys.map((key) => ({
    field: `${prefix}${key}`,
    before: before[key] ?? null,
    after: after[key] ?? null,
  }));
}

function customValuesOf({ customFields }: ShownRecord): Readonly<Record<string, string | number>> {
  return Object.fromEntries(customFields.map(({ label, value }) => [label, value]));
}

/** A single field's change, as when Omniva rolls a renewal or expires a record. */
export function oneFieldChange(
  field: string,
  before: ChangedValue,
  after: ChangedValue,
): readonly FieldChange[] {
  return [{ field, before, after }];
}
