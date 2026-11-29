/** What a recurrence repeats by (GLOSSARY.md, Recurrence). */
export const RECURRENCE_FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

/** Every so many days, weeks, months or years: the cycle of an Obligation, Task or Event. */
export interface RecurrenceRule {
  readonly frequency: RecurrenceFrequency;
  /** Every how many of them, 1 to `MAX_RECURRENCE_INTERVAL`. */
  readonly interval: number;
}

/** Every 99 years is already beyond a life; anything larger is a typo. */
const MAX_RECURRENCE_INTERVAL = 99;

const ICALENDAR_FREQUENCY: Readonly<Record<RecurrenceFrequency, string>> = {
  daily: 'DAILY',
  weekly: 'WEEKLY',
  monthly: 'MONTHLY',
  yearly: 'YEARLY',
};

/** FREQ first, then an optional INTERVAL without leading zeros: the form Omniva writes. */
const RULE = /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;INTERVAL=([1-9]\d*))?$/;

/**
 * Reads the iCalendar RRULE subset Omniva repeats by (RFC 5545): FREQ, and INTERVAL up to
 * `MAX_RECURRENCE_INTERVAL`. Anything more (COUNT, UNTIL, BY… parts) is refused rather than
 * half-understood. One reading differs from RFC 5545: a monthly or yearly cycle from a day a
 * month lacks lands on that month's last day (`occurrenceAt`), where RFC 5545 skips the month,
 * so whatever writes Omniva's recurrences out for other calendars must say so with BYSETPOS.
 */
export function parseRecurrenceRule(text: string): RecurrenceRule | undefined {
  const match = RULE.exec(text);
  if (!match) return undefined;
  const frequency = RECURRENCE_FREQUENCIES.find(
    (candidate) => ICALENDAR_FREQUENCY[candidate] === match[1],
  );
  const interval = match[2] === undefined ? 1 : Number(match[2]);
  if (frequency === undefined || interval > MAX_RECURRENCE_INTERVAL) return undefined;
  return { frequency, interval };
}

/** The rule as an iCalendar RRULE, always naming its interval. */
export function formatRecurrenceRule({ frequency, interval }: RecurrenceRule): string {
  return `FREQ=${ICALENDAR_FREQUENCY[frequency]};INTERVAL=${String(interval)}`;
}
