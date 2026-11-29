import { isDeepStrictEqual } from 'node:util';
import type { ChangedValue, FieldChange, RecordView } from '@omniva/schemas';

/** What of a record its history shows before and after. */
export type ShownRecord = Pick<
  RecordView,
  'title' | 'fields' | 'tags' | 'customFields' | 'lifecycleState'
>;

/**
 * What the change altered, for the record's history: its title, each field, its tags, each
 * custom field (by its label) and its lifecycle state, in that order. What it did to its
 * reminder rules and recurrence is on the timeline as the change alone.
 */
export function fieldChangesOf(before: ShownRecord, after: ShownRecord): readonly FieldChange[] {
  const changes: readonly FieldChange[] = [
    { field: 'title', before: before.title, after: after.title },
    ...valueChangesOf('fields.', before.fields, after.fields),
    { field: 'tags', before: [...before.tags], after: [...after.tags] },
    ...valueChangesOf('customFields.', customValuesOf(before), customValuesOf(after)),
    { field: 'lifecycleState', before: before.lifecycleState, after: after.lifecycleState },
  ];
  return changes.filter((change) => !isDeepStrictEqual(change.before, change.after));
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
