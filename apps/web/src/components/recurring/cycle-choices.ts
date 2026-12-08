import {
  formatRecurrenceRule,
  parseRecurrenceRule,
  type RecurrenceFrequency,
  type RecurrenceRule,
} from '@omniva/domain-rules';

/** The three cycles the segments name. */
export const SEGMENT_RULES = {
  week: formatRecurrenceRule({ frequency: 'weekly', interval: 1 }),
  month: formatRecurrenceRule({ frequency: 'monthly', interval: 1 }),
  year: formatRecurrenceRule({ frequency: 'yearly', interval: 1 }),
} as const;

/** The cycles "Other…" lists by name, besides a custom one: every 3 and every 6 months. */
export const OTHER_PRESET_RULES = [
  formatRecurrenceRule({ frequency: 'monthly', interval: 3 }),
  formatRecurrenceRule({ frequency: 'monthly', interval: 6 }),
] as const;

export const CUSTOM_CHOICE = 'custom';
export const NO_CYCLE_CHOICE = '';

/** The units a custom cycle counts in, from days to years. */
export const CUSTOM_FREQUENCIES: readonly RecurrenceFrequency[] = [
  'daily',
  'weekly',
  'monthly',
  'yearly',
];

const DEFAULT_CUSTOM: RecurrenceRule = { frequency: 'monthly', interval: 2 };

/** Which entry of the "Other…" list a rule is: none, a preset, or else a custom cycle. */
export function otherChoiceOf(rule: string): string {
  if (rule === '' || (OTHER_PRESET_RULES as readonly string[]).includes(rule)) return rule;
  return CUSTOM_CHOICE;
}

/** The custom cycle a rule holds, or the one "Custom…" starts with when it holds none. */
export function customCycleOf(rule: string): RecurrenceRule {
  return parseRecurrenceRule(rule) ?? DEFAULT_CUSTOM;
}

/** A custom cycle as a rule, or nothing when the interval is not a whole number from 1 to 99. */
export function customRuleOf(frequency: RecurrenceFrequency, intervalText: string): string {
  const interval = Number(intervalText);
  const rule = formatRecurrenceRule({ frequency, interval });
  return Number.isInteger(interval) && parseRecurrenceRule(rule) !== undefined ? rule : '';
}
