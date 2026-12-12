import type { CalendarDate } from '@omniva/domain-types';
import { addCalendarMonths } from '../calendar/add-calendar-months.js';
import { dayNumberOf } from '../calendar/day-number.js';
import { daysInMonth } from '../calendar/days-in-month.js';
import { parseDateValue } from '../key-dates/parse-date-value.js';
import { exactDayOf } from './trip-status.js';

/** How long after the Trip an Identity document must still be valid, unless the Trip says. */
export const DEFAULT_TRIP_DOCUMENT_MARGIN_MONTHS = 6;

export interface TravellerDocument {
  readonly id: string;
  readonly title: string;
  readonly expiresOn: string | undefined;
}

/** What the check says of one Traveller; `cannot_tell` is said rather than guessed. */
export type TripDocumentOutcome = 'valid' | 'expires_too_soon' | 'cannot_tell' | 'no_document';

export interface TripDocumentCheck {
  readonly outcome: TripDocumentOutcome;
  /** The day the document must be valid through; none when the Trip has no end day. */
  readonly requiredThrough: CalendarDate | undefined;
  /** The document the answer rests on, when there is one. */
  readonly document: { readonly id: string; readonly title: string } | undefined;
}

/**
 * The day an Identity document must be valid through: the end of the Trip plus the margin. Not
 * known while the Trip has no exact end day.
 */
export function tripDocumentsRequiredThrough(
  tripEndsOn: string | undefined,
  marginMonths: number | undefined,
): CalendarDate | undefined {
  const end = exactDayOf(tripEndsOn);
  return end === undefined
    ? undefined
    : addCalendarMonths(end, tripDocumentMarginMonths(marginMonths));
}

type DocumentVerdict = 'valid' | 'expires_too_soon' | 'cannot_tell';

/** Better answers first: one document that lasts settles it; one unreadable keeps it open. */
const VERDICT_ORDER: readonly DocumentVerdict[] = ['valid', 'cannot_tell', 'expires_too_soon'];

/** A margin that is not a whole, non-negative number of months is not one: the default holds. */
export function tripDocumentMarginMonths(months: number | undefined): number {
  return months !== undefined && Number.isInteger(months) && months >= 0
    ? months
    : DEFAULT_TRIP_DOCUMENT_MARGIN_MONTHS;
}

/**
 * A month-only expiry is somewhere in its month: certainly enough if even its first day is
 * late enough, certainly short if its last day is too early, otherwise it cannot be told.
 */
function verdictOf(expiresOn: string | undefined, required: CalendarDate): DocumentVerdict {
  const expiry = expiresOn === undefined ? undefined : parseDateValue(expiresOn);
  if (expiry === undefined || expiry.precision === 'missing') return 'cannot_tell';
  const needed = dayNumberOf(required);
  if (expiry.precision === 'exact') {
    return dayNumberOf(expiry.date) >= needed ? 'valid' : 'expires_too_soon';
  }
  const first = { year: expiry.year, month: expiry.month, day: 1 };
  const last = { ...first, day: daysInMonth(expiry.year, expiry.month) };
  if (dayNumberOf(first) >= needed) return 'valid';
  return dayNumberOf(last) < needed ? 'expires_too_soon' : 'cannot_tell';
}

/**
 * Whether a Traveller's Identity documents are valid through the Trip plus a margin (spec H7
 * 119, GLOSSARY.md, Trip check). It is "valid" only on a document that surely lasts.
 */
export function tripDocumentCheck({
  tripEndsOn,
  marginMonths,
  documents,
}: {
  readonly tripEndsOn: string | undefined;
  readonly marginMonths: number | undefined;
  readonly documents: readonly TravellerDocument[];
}): TripDocumentCheck {
  const requiredThrough = tripDocumentsRequiredThrough(tripEndsOn, marginMonths);
  if (documents.length === 0)
    return { outcome: 'no_document', requiredThrough, document: undefined };
  const judged = documents.map((document) => ({
    document,
    verdict:
      requiredThrough === undefined
        ? 'cannot_tell'
        : verdictOf(document.expiresOn, requiredThrough),
  }));
  for (const verdict of VERDICT_ORDER) {
    const found = judged.find((candidate) => candidate.verdict === verdict);
    if (found === undefined) continue;
    const { id, title } = found.document;
    return { outcome: verdict, requiredThrough, document: { id, title } };
  }
  // Every document has one of the three verdicts, so the loop always answers.
  throw new Error('A traveller with documents has a verdict for each.');
}
