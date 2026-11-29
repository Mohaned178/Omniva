import { isDeepStrictEqual } from 'node:util';
import { longestReminderLead } from '@omniva/domain-rules';
import type { ReminderRule, TypeDefinition } from '@omniva/schemas';
import { InvalidInput } from '../../platform/http/invalid-input.js';
import type { KeptRecurrence } from './kept-recurrence.js';

interface RemindersOfRecurrence {
  readonly type: TypeDefinition;
  readonly recurrence: KeptRecurrence | undefined;
  readonly reminderRules: readonly ReminderRule[];
}

/**
 * The Type's default reminders that fit the record's cycle. A default that would come before
 * the previous occurrence is Omniva's own choice, so it is left out rather than refused: a
 * monthly subscription gets no "30 days before" reminder (spec D47).
 */
export function defaultRemindersWithinCycle({
  type,
  recurrence,
  reminderRules,
}: RemindersOfRecurrence): readonly ReminderRule[] {
  return reminderRules.filter((rule) => fitsTheCycle(type, recurrence, rule));
}

/**
 * The record's reminders once its cycle may have changed. While they are still the defaults
 * Omniva fitted to the old cycle, they are fitted to the new one, so giving a subscription a
 * monthly cycle drops its "30 days before" default and a yearly one brings it back. The user's
 * own reminders stay as they are, for `assertRemindersWithinCycle` to judge.
 */
export function remindersAfterCycleChange({
  type,
  reminderRules,
  before,
  recurrence,
}: RemindersOfRecurrence & {
  readonly before: KeptRecurrence | undefined;
}): readonly ReminderRule[] {
  const defaults = type.defaultReminderRules;
  const fittedBefore = defaultRemindersWithinCycle({
    type,
    recurrence: before,
    reminderRules: defaults,
  });
  if (!isDeepStrictEqual(reminderRules, fittedBefore)) return reminderRules;
  return defaultRemindersWithinCycle({ type, recurrence, reminderRules: defaults });
}

/**
 * Refuses the user's own reminder on a repeating date that would come before the occurrence
 * before it: Omniva could only send it once that earlier occurrence had passed, so late.
 */
export function assertRemindersWithinCycle({
  type,
  recurrence,
  reminderRules,
}: RemindersOfRecurrence): void {
  const index = reminderRules.findIndex((rule) => !fitsTheCycle(type, recurrence, rule));
  if (index >= 0)
    throw new InvalidInput(`Invalid fields: reminderRules.${String(index)}.daysBefore`);
}

function fitsTheCycle(
  type: TypeDefinition,
  recurrence: KeptRecurrence | undefined,
  { keyDateField, daysBefore }: ReminderRule,
): boolean {
  if (recurrence === undefined || keyDateField !== type.recurringKeyDateField) return true;
  return daysBefore <= longestReminderLead(recurrence.rule);
}
