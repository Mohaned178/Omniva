import type { DateValue } from '@omniva/domain-types';
import { parseTimedValue } from '../timed/timed-value.js';
import { parseDateValue } from './parse-date-value.js';

/**
 * A Key date field's value as the date it means. A Timed Event's start counts as the day it
 * falls on in its own time zone (GLOSSARY.md, Timed Event); its time is the Event's own.
 */
export function keyDateValueOf(text: string): DateValue | undefined {
  const timed = parseTimedValue(text);
  return timed === undefined ? parseDateValue(text) : { precision: 'exact', date: timed.date };
}
