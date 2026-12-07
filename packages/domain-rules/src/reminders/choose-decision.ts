import type { CalendarDate } from '@omniva/domain-types';
import { dayNumberOf } from '../calendar/day-number.js';
import { URGENT_WITHIN_DAYS } from './notice-to-deliver.js';

/**
 * What the Overview's decision card asks about (frontend plan, Q4): a renewal that is coming up,
 * an Ending commitment whose date has come ("has it ended?"), or a record that has expired and
 * waits for its new date.
 */
export type DecisionKind = 'renewal' | 'ending' | 'expired';

/** A Key date that may need the user to decide something about it. */
export interface DecisionCandidate {
  readonly kind: DecisionKind;
  readonly recordId: string;
  readonly fieldKey: string;
  /** An exact day: a date known only to the month is never a decision. */
  readonly date: CalendarDate;
  /** When the date's reminders come, as days before it. */
  readonly reminderDaysBefore: readonly number[];
}

/**
 * How many days ahead of a renewal Omniva asks about it: as far as its reminders reach, and
 * never less than the urgent window. A monthly subscription has no reminder (its cycle is too
 * short for one), yet it still gets a week's notice to keep or cancel it.
 */
export function renewalDecisionWindowDays(reminderDaysBefore: readonly number[]): number {
  return Math.max(URGENT_WITHIN_DAYS, ...reminderDaysBefore);
}

/** An expired record is asked about first, then an ending commitment, then a renewal. */
const KIND_ORDER: Readonly<Record<DecisionKind, number>> = { expired: 0, ending: 1, renewal: 2 };

function needsDecision(candidate: DecisionCandidate, today: CalendarDate): boolean {
  const daysUntil = dayNumberOf(candidate.date) - dayNumberOf(today);
  switch (candidate.kind) {
    case 'renewal':
      return daysUntil >= 0 && daysUntil <= renewalDecisionWindowDays(candidate.reminderDaysBefore);
    // It should have ended by its date; before that, asking would only repeat the cancellation.
    case 'ending':
      return daysUntil <= 0;
    case 'expired':
      return true;
    default: {
      const unknownKind: never = candidate.kind;
      throw new Error(`Unknown decision kind: ${String(unknownKind)}`);
    }
  }
}

function soonestFirst(a: DecisionCandidate, b: DecisionCandidate): number {
  return (
    dayNumberOf(a.date) - dayNumberOf(b.date) ||
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
    a.recordId.localeCompare(b.recordId) ||
    a.fieldKey.localeCompare(b.fieldKey)
  );
}

/**
 * The one decision to put to the user, or none: of the dates that need a decision, the soonest
 * (frontend plan, Q4). Everything else stays in Coming up.
 */
export function chooseDecision<T extends DecisionCandidate>(
  candidates: readonly T[],
  today: CalendarDate,
): T | undefined {
  return candidates.filter((candidate) => needsDecision(candidate, today)).sort(soonestFirst)[0];
}
