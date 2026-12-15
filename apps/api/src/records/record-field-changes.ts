import { isDeepStrictEqual } from 'node:util';
import { COVER_FILE_CHANGE } from '@omniva/schemas';
import type { ChangedValue, FieldChange, RecordView } from '@omniva/schemas';

const FIELDS_PREFIX = 'fields.';

/** What of a record its history shows before and after. */
export type ShownRecord = Pick<
  RecordView,
  | 'title'
  | 'fields'
  | 'tags'
  | 'customFields'
  | 'lifecycleState'
  | 'coverFileId'
  | 'reminderRules'
  | 'recurrence'
>;

/** What of a change a record's history names without its values. */
export interface Withholding {
  /** The keys of the Type's Sensitive fields (GLOSSARY.md), whose values stay off it (ADR 0013). */
  readonly withheld: ReadonlySet<string>;
}

/**
 * What the change altered, for the record's history: its title, each field, its tags, each
 * custom field (by its label), each reminder rule (by its Key date), its cycle, whether it
 * renews automatically, its lifecycle state and its Cover photo, in that order, then any
 * Sensitive field, named without what it held.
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
    ...reminderChangesOf(before, after),
    ...recurrenceChangesOf(before, after),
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

/** The days before each Key date a reminder comes, before and after; null where there is none. */
function reminderChangesOf(before: ShownRecord, after: ShownRecord): readonly FieldChange[] {
  const daysBefore = ({ reminderRules }: ShownRecord) =>
    Object.fromEntries(
      reminderRules.map(({ keyDateField, daysBefore }) => [keyDateField, daysBefore]),
    );
  return valueChangesOf('reminderRules.', daysBefore(before), daysBefore(after));
}

/** How it repeats, and, while it repeats on both sides, whether it renews on its own. */
function recurrenceChangesOf(before: ShownRecord, after: ShownRecord): readonly FieldChange[] {
  const changes: FieldChange[] = [
    {
      field: 'recurrence',
      before: before.recurrence?.rule ?? null,
      after: after.recurrence?.rule ?? null,
    },
  ];
  if (before.recurrence !== null && after.recurrence !== null) {
    const answer = ({ recurrence }: ShownRecord) =>
      recurrence?.isAutoRenewing === true ? 'yes' : 'no';
    changes.push({ field: 'autoRenewing', before: answer(before), after: answer(after) });
  }
  return changes;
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
