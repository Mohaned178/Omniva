import type { CalendarDate } from '@omniva/domain-types';
import { addCalendarDays } from '../calendar/add-calendar-days.js';
import { addCalendarMonths } from '../calendar/add-calendar-months.js';
import { dayNumberOf } from '../calendar/day-number.js';
import type { RecurrenceRule } from './recurrence-rule.js';

const DAYS_PER_WEEK = 7;
const MONTHS_PER_YEAR = 12;

/**
 * A recurring Key date (GLOSSARY.md, Recurrence): its rule, counted from the day it started.
 * The day has no time zone; a Timed Event's local time of day travels beside it.
 */
export interface Recurrence {
  readonly rule: RecurrenceRule;
  readonly startsOn: CalendarDate;
}

/** Days from `from`, inclusive, to `until`, exclusive. */
export interface DayWindow {
  readonly from: CalendarDate;
  readonly until: CalendarDate;
}

/**
 * The occurrence `index` cycles after the start (index 0 is the start). Every occurrence is
 * counted from the start itself, never from the one before, so a monthly renewal on the 31st
 * that fell on 28 February is back on the 31st in March (31 March → 30 April, as renewals do in
 * everyday life, where RFC 5545 would skip the shorter month).
 */
export function occurrenceAt({ rule, startsOn }: Recurrence, index: number): CalendarDate {
  const steps = index * rule.interval;
  switch (rule.frequency) {
    case 'daily':
      return addCalendarDays(startsOn, steps);
    case 'weekly':
      return addCalendarDays(startsOn, steps * DAYS_PER_WEEK);
    case 'monthly':
      return addCalendarMonths(startsOn, steps);
    case 'yearly':
      return addCalendarMonths(startsOn, steps * MONTHS_PER_YEAR);
    default: {
      const unknownFrequency: never = rule.frequency;
      throw new Error(`Unknown frequency ${String(unknownFrequency)}`);
    }
  }
}

/** The first occurrence on or after the day; the start itself while it is still ahead. */
export function nextOccurrenceOnOrAfter(recurrence: Recurrence, day: CalendarDate): CalendarDate {
  return occurrenceAt(recurrence, firstIndexOnOrAfter(recurrence, day));
}

/** The occurrences in the window, earliest first. */
export function occurrencesWithin(
  recurrence: Recurrence,
  { from, until }: DayWindow,
): readonly CalendarDate[] {
  const end = dayNumberOf(until);
  const found: CalendarDate[] = [];
  for (let index = firstIndexOnOrAfter(recurrence, from); ; index += 1) {
    const occurrence = occurrenceAt(recurrence, index);
    if (dayNumberOf(occurrence) >= end) return found;
    found.push(occurrence);
  }
}

/** Whether the day is one of the recurrence's own days. */
export function isOccurrenceOf(recurrence: Recurrence, day: CalendarDate): boolean {
  return dayNumberOf(nextOccurrenceOnOrAfter(recurrence, day)) === dayNumberOf(day);
}

/**
 * The index of the first occurrence on or after the day: estimated from the distance, which
 * can only overshoot by one cycle when a month's last day stands in for the start's day, then
 * corrected by stepping.
 */
function firstIndexOnOrAfter(recurrence: Recurrence, day: CalendarDate): number {
  const target = dayNumberOf(day);
  let index = Math.max(0, estimatedIndex(recurrence, day) - 1);
  while (dayNumberOf(occurrenceAt(recurrence, index)) < target) index += 1;
  return index;
}

/** How many whole cycles lie between the start and the day, never more than really do. */
function estimatedIndex({ rule, startsOn }: Recurrence, day: CalendarDate): number {
  switch (rule.frequency) {
    case 'daily':
      return Math.floor((dayNumberOf(day) - dayNumberOf(startsOn)) / rule.interval);
    case 'weekly':
      return Math.floor(
        (dayNumberOf(day) - dayNumberOf(startsOn)) / (DAYS_PER_WEEK * rule.interval),
      );
    case 'monthly':
      return Math.floor(monthsBetween(startsOn, day) / rule.interval);
    case 'yearly':
      return Math.floor(monthsBetween(startsOn, day) / (MONTHS_PER_YEAR * rule.interval));
    default: {
      const unknownFrequency: never = rule.frequency;
      throw new Error(`Unknown frequency ${String(unknownFrequency)}`);
    }
  }
}

function monthsBetween(from: CalendarDate, to: CalendarDate): number {
  return (to.year - from.year) * MONTHS_PER_YEAR + (to.month - from.month);
}
