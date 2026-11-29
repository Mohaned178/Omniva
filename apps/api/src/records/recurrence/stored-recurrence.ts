import { calendarDateOf, parseRecurrenceRule, type Recurrence } from '@omniva/domain-rules';

/** A recurrence as a record or its Key date stores it: the rule and the day it counts from. */
export interface StoredRecurrenceColumns {
  readonly recurrenceRule: string | null;
  readonly recurrenceStartsOn: Date | null;
}

/** The stored recurrence; undefined when the columns hold none. */
export function storedRecurrenceOf({
  recurrenceRule,
  recurrenceStartsOn,
}: StoredRecurrenceColumns): Recurrence | undefined {
  if (recurrenceRule === null || recurrenceStartsOn === null) return undefined;
  const rule = parseRecurrenceRule(recurrenceRule);
  // Written only after the shared schema read it, so anything else is a corrupt row.
  if (rule === undefined) throw new Error('A stored recurrence rule could not be read');
  return { rule, startsOn: calendarDateOf(recurrenceStartsOn) };
}
