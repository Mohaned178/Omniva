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
export const MAX_RECURRENCE_INTERVAL = 99;

const ICALENDAR_FREQUENCY: Readonly<Record<RecurrenceFrequency, string>> = {
  daily: 'DAILY',
  weekly: 'WEEKLY',
  monthly: 'MONTHLY',
  yearly: 'YEARLY',
};

/** FREQ first, then an optional INTERVAL without leading zeros: the form Omniva writes. */
const RULE = /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;INTERVAL=([1-9]\d?))?$/;

/**
 * Reads the iCalendar RRULE subset Omniva repeats by (RFC 5545): FREQ, and INTERVAL up to 99.
 * Anything more (COUNT, UNTIL, BY… parts) is refused rather than half-understood, so a stored
 * rule always means exactly what Omniva does with it.
 */
export function parseRecurrenceRule(text: string): RecurrenceRule | undefined {
  const match = RULE.exec(text);
  if (!match) return undefined;
  const frequency = RECURRENCE_FREQUENCIES.find(
    (candidate) => ICALENDAR_FREQUENCY[candidate] === match[1],
  );
  if (frequency === undefined) return undefined;
  return { frequency, interval: match[2] === undefined ? 1 : Number(match[2]) };
}

/** The rule as an iCalendar RRULE, always naming its interval. */
export function formatRecurrenceRule({ frequency, interval }: RecurrenceRule): string {
  return `FREQ=${ICALENDAR_FREQUENCY[frequency]};INTERVAL=${String(interval)}`;
}
