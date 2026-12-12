import { isDeepStrictEqual } from 'node:util';
import { lifecycleAfterNewDate, normalizedTags } from '@omniva/domain-rules';
import type {
  CustomFields,
  LifecycleState,
  RecordFields,
  RecordView,
  ReminderRule,
  TypeDefinition,
  UpdateRecordRequest,
} from '@omniva/schemas';
import { renewalFieldOf } from './key-dates/key-date-roles.js';
import {
  keptRecurrenceOf,
  recurrenceColumnsOf,
  type KeptRecurrence,
} from './recurrence/kept-recurrence.js';
import { recurrenceForChange } from './recurrence/recurrence-for-change.js';
import {
  assertRemindersWithinCycle,
  remindersAfterCycleChange,
} from './recurrence/reminders-within-cycle.js';
import type { StoredRecord } from './stored-record.js';
import { validFields, validReminderRules } from './valid-record-input.js';

/** What a record becomes once an update is made. */
export interface ChangedRecord {
  readonly title: string;
  readonly fields: RecordFields;
  readonly tags: readonly string[];
  readonly customFields: CustomFields;
  readonly reminderRules: readonly ReminderRule[];
  readonly recurrence: KeptRecurrence | undefined;
  readonly lifecycleState: LifecycleState | null;
  /** The file chosen as its Cover photo, null for none; not yet checked to be one of its images. */
  readonly coverFileId: string | null;
}

/**
 * The record once the update is made, checked against its Type: new fields, rules or a
 * recurrence replace the old ones as a whole. Reminders that are still Omniva's defaults follow
 * a changed cycle; the user's own are refused if they no longer fit it. Giving an expired
 * record's renewal a new date brings it back into use (GLOSSARY.md, Expired). Tags and custom
 * fields, when given, replace the record's own as a whole. A Cover photo given, or null to take it
 * away, replaces the old one.
 */
export function changedRecordOf(
  type: TypeDefinition,
  stored: StoredRecord,
  current: RecordView,
  request: UpdateRecordRequest,
): ChangedRecord {
  const fields = request.fields === undefined ? current.fields : validFields(type, request.fields);
  const before = keptRecurrenceOf(stored);
  const recurrence = recurrenceForChange({
    type,
    fields,
    requested: request.recurrence,
    current: { recurrence: before, fields: current.fields },
  });
  const reminderRules =
    request.reminderRules === undefined
      ? remindersAfterCycleChange({
          type,
          reminderRules: current.reminderRules,
          before,
          recurrence,
        })
      : validReminderRules(type, request.reminderRules);
  assertRemindersWithinCycle({ type, recurrence, reminderRules });
  return {
    title: request.title ?? current.title,
    fields,
    tags: request.tags === undefined ? current.tags : normalizedTags(request.tags),
    customFields: request.customFields ?? current.customFields,
    reminderRules,
    recurrence,
    lifecycleState: lifecycleAfterChange(type, stored.lifecycleState, current.fields, fields),
    coverFileId: request.coverFileId === undefined ? current.coverFileId : request.coverFileId,
  };
}

/** Whether the update leaves everything as it was, so it is no change and nothing is noted. */
export function isUnchanged(current: RecordView, stored: StoredRecord, changed: ChangedRecord) {
  return (
    changed.title === current.title &&
    isDeepStrictEqual(changed.fields, current.fields) &&
    isDeepStrictEqual(changed.tags, current.tags) &&
    isDeepStrictEqual(changed.customFields, current.customFields) &&
    isDeepStrictEqual(changed.reminderRules, current.reminderRules) &&
    isDeepStrictEqual(recurrenceColumnsOf(changed.recurrence), {
      recurrenceRule: stored.recurrenceRule,
      recurrenceStartsOn: stored.recurrenceStartsOn,
      isAutoRenewing: stored.isAutoRenewing,
    }) &&
    changed.lifecycleState === stored.lifecycleState &&
    changed.coverFileId === current.coverFileId
  );
}

/** A new day for the record's renewal or expiry brings an expired record back into use. */
function lifecycleAfterChange(
  type: TypeDefinition,
  state: LifecycleState | null,
  before: RecordFields,
  after: RecordFields,
): LifecycleState | null {
  const renewal = renewalFieldOf(type);
  if (state === null || renewal === undefined || before[renewal] === after[renewal]) return state;
  return lifecycleAfterNewDate(type.block, state);
}
