import type { RecurrenceFrequency, RecurrenceRule } from './recurrence-rule.js';

/** The words a spreadsheet uses for how often something renews, and the frequency each means. */
const FREQUENCY_OF_WORD: Readonly<Record<string, RecurrenceFrequency>> = {
  week: 'weekly',
  weekly: 'weekly',
  month: 'monthly',
  monthly: 'monthly',
  year: 'yearly',
  yearly: 'yearly',
};

/**
 * The cycle a word names, once each: "month" and "Monthly" both mean every month. Undefined
 * for any other text, since Omniva never guesses how often something renews.
 */
export function cycleOfWord(word: string): RecurrenceRule | undefined {
  const normalised = word.trim().toLowerCase();
  if (!Object.hasOwn(FREQUENCY_OF_WORD, normalised)) return undefined;
  const frequency = FREQUENCY_OF_WORD[normalised];
  return frequency === undefined ? undefined : { frequency, interval: 1 };
}
