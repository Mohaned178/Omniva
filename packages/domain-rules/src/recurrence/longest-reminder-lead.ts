import type { RecurrenceRule } from './recurrence-rule.js';

const DAYS_PER_WEEK = 7;
/** February in a common year; a month's last day standing in for the 31st is never shorter. */
const SHORTEST_MONTH_DAYS = 28;
const COMMON_YEAR_DAYS = 365;

/**
 * How many days before an occurrence its reminder may come at most: a day after the occurrence
 * before it. A longer lead would remind of the next occurrence before the current one has
 * happened, which Omniva only learns about once the current one has passed. Several months are
 * counted as that many Februaries, a little shorter than any real run of months, so the limit
 * is safe whatever day the recurrence started on.
 */
export function longestReminderLead({ frequency, interval }: RecurrenceRule): number {
  switch (frequency) {
    case 'daily':
      return interval - 1;
    case 'weekly':
      return interval * DAYS_PER_WEEK - 1;
    case 'monthly':
      return interval * SHORTEST_MONTH_DAYS - 1;
    case 'yearly':
      return interval * COMMON_YEAR_DAYS - 1;
    default: {
      const unknownFrequency: never = frequency;
      throw new Error(`Unknown frequency ${String(unknownFrequency)}`);
    }
  }
}
