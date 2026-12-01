import type { CalendarDate } from '@omniva/domain-types';
import { addCalendarDays } from '../calendar/add-calendar-days.js';
import { dayNumberOf } from '../calendar/day-number.js';
import type { DatedKeyDate } from '../reminders/outstanding-due-notices.js';
import { lastDayOf } from './last-day-of.js';

/** How many days ahead an expiry counts as soon (GLOSSARY.md, Smart view). */
export const EXPIRING_SOON_DAYS = 90;

/**
 * Whether an expiry Key date has yet to pass and falls within the coming `EXPIRING_SOON_DAYS`.
 * A month-only date has not passed until its month has, and counts from the first of its month,
 * as its reminder does.
 */
export function isExpiringSoon(today: CalendarDate, expiry: DatedKeyDate): boolean {
  const hasNotPassed = dayNumberOf(lastDayOf(expiry)) >= dayNumberOf(today);
  const isWithinWindow =
    dayNumberOf(expiry.day) <= dayNumberOf(addCalendarDays(today, EXPIRING_SOON_DAYS));
  return hasNotPassed && isWithinWindow;
}
