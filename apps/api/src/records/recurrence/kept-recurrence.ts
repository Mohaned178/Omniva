import {
  calendarDateOf,
  formatRecurrenceRule,
  parseRecurrenceRule,
  type Recurrence,
} from '@omniva/domain-rules';
import type { RecordRecurrence } from '@omniva/schemas';
import { dateColumnOf } from '../../platform/database/date-column.js';

/** A record's recurrence as Records core keeps it (GLOSSARY.md, Recurrence). */
export interface KeptRecurrence {
  /** The rule, and the day it counts from: the date the user last gave, which auto-rolls keep. */
  readonly recurrence: Recurrence;
  /** Whether an Obligation renews automatically; undefined for a Task or Event. */
  readonly isAutoRenewing: boolean | undefined;
}

/** The record's recurrence columns, all null when it does not repeat. */
export interface RecurrenceColumns {
  readonly recurrenceRule: string | null;
  readonly recurrenceStartsOn: Date | null;
  readonly isAutoRenewing: boolean | null;
}

export function keptRecurrenceOf(columns: RecurrenceColumns): KeptRecurrence | undefined {
  if (columns.recurrenceRule === null || columns.recurrenceStartsOn === null) return undefined;
  const rule = parseRecurrenceRule(columns.recurrenceRule);
  // Written only after the shared schema read it, so anything else is a corrupt row.
  if (rule === undefined) throw new Error('A stored recurrence rule could not be read');
  return {
    recurrence: { rule, startsOn: calendarDateOf(columns.recurrenceStartsOn) },
    isAutoRenewing: columns.isAutoRenewing ?? undefined,
  };
}

export function recurrenceColumnsOf(kept: KeptRecurrence | undefined): RecurrenceColumns {
  if (kept === undefined) {
    return { recurrenceRule: null, recurrenceStartsOn: null, isAutoRenewing: null };
  }
  return {
    recurrenceRule: formatRecurrenceRule(kept.recurrence.rule),
    recurrenceStartsOn: dateColumnOf(kept.recurrence.startsOn),
    isAutoRenewing: kept.isAutoRenewing ?? null,
  };
}

/** The recurrence as the API shows it: the rule in Omniva's one form, and no start day. */
export function recurrenceViewOf(kept: KeptRecurrence | undefined): RecordRecurrence | null {
  if (kept === undefined) return null;
  return {
    rule: formatRecurrenceRule(kept.recurrence.rule),
    ...(kept.isAutoRenewing !== undefined && { isAutoRenewing: kept.isAutoRenewing }),
  };
}
