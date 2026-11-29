import type { CalendarDate } from '@omniva/domain-types';
import { addCalendarMonths } from '../calendar/add-calendar-months.js';
import type { DayWindow } from './occurrences.js';

/** About thirteen months, so a yearly occurrence and the month after it are always in view (spec, Recurrence). */
export const OCCURRENCE_WINDOW_MONTHS = 13;

/** The occurrence window (GLOSSARY.md): from today up to, not including, thirteen months on. */
export function occurrenceWindowFrom(today: CalendarDate): DayWindow {
  return { from: today, until: addCalendarMonths(today, OCCURRENCE_WINDOW_MONTHS) };
}
