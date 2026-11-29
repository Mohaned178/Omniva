import { isDeepStrictEqual } from 'node:util';
import type { ChangedValue, FieldChange, RecordView } from '@omniva/schemas';

/** What of a record its history shows before and after. */
export type ShownRecord = Pick<RecordView, 'title' | 'fields' | 'tags' | 'lifecycleState'>;

/**
 * What the change altered, for the record's history: its title, each field, its tags and its
 * lifecycle state, in that order. What it did to the rest (reminder rules, recurrence, custom
 * fields) is on the timeline as the change alone.
 */
export function fieldChangesOf(before: ShownRecord, after: ShownRecord): readonly FieldChange[] {
  const fieldKeys = [...new Set([...Object.keys(before.fields), ...Object.keys(after.fields)])];
  const changes: readonly FieldChange[] = [
    { field: 'title', before: before.title, after: after.title },
    ...fieldKeys.map((key) => ({
      field: `fields.${key}`,
      before: before.fields[key] ?? null,
      after: after.fields[key] ?? null,
    })),
    { field: 'tags', before: [...before.tags], after: [...after.tags] },
    { field: 'lifecycleState', before: before.lifecycleState, after: after.lifecycleState },
  ];
  return changes.filter((change) => !isDeepStrictEqual(change.before, change.after));
}

/** A single field's change, as when Omniva rolls a renewal or expires a record. */
export function oneFieldChange(
  field: string,
  before: ChangedValue,
  after: ChangedValue,
): readonly FieldChange[] {
  return [{ field, before, after }];
}
