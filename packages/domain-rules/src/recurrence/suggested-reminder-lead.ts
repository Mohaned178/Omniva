import { longestReminderLead } from './longest-reminder-lead.js';
import type { RecurrenceRule } from './recurrence-rule.js';

/** What a commitment that comes round often is reminded of: a few days to have the money ready. */
const FREQUENT_CYCLE_LEAD_DAYS = 3;

/**
 * How many days before a Key date Omniva suggests its reminder: the Type's own lead, shortened
 * when the date repeats too often for it. A lead longer than the cycle would come before the
 * previous occurrence (`longestReminderLead`), so a few days is suggested instead, and the day
 * itself where even that is too long. The suggestion is never longer than the Type's own.
 */
export function suggestedReminderLead({
  typeLead,
  cycle,
}: {
  readonly typeLead: number;
  readonly cycle?: RecurrenceRule | undefined;
}): number {
  if (cycle === undefined) return typeLead;
  const longest = longestReminderLead(cycle);
  if (typeLead <= longest) return typeLead;
  return Math.min(FREQUENT_CYCLE_LEAD_DAYS, longest);
}
