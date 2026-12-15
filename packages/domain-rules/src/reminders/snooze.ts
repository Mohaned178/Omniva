import type { CalendarDate } from '@omniva/domain-types';
import { addCalendarDays } from '../calendar/add-calendar-days.js';
import { dayNumberOf } from '../calendar/day-number.js';
import { lastDayOf } from '../key-dates/last-day-of.js';
import type { DatedKeyDate, ReminderHandling } from './outstanding-due-notices.js';

/** How far "Snooze for a week" puts a reminder off, when the date is further than that. */
const WEEK_IN_DAYS = 7;

/**
 * Whether a Key date belongs on the attention list, given what the user did about its reminder
 * (GLOSSARY.md, Handled, Snoozed): a handled date is off it for good, a snoozed one until the
 * day its snooze ends, which is never later than the date itself, so a reminder is never hidden
 * past its date.
 */
export function isOnAttentionList(
  handling: ReminderHandling,
  today: CalendarDate,
  keyDate: DatedKeyDate,
): boolean {
  const capped = cappedAtItsDate(handling, keyDate);
  switch (capped.status) {
    case 'open':
      return true;
    case 'handled':
      return false;
    case 'snoozed':
      return dayNumberOf(capped.until) <= dayNumberOf(today);
    default: {
      const unknownStatus: never = capped;
      return unknownStatus;
    }
  }
}

/** A snooze must end after today: a snooze that ends today or earlier snoozes nothing. */
export function isSnoozeAhead(until: CalendarDate, today: CalendarDate): boolean {
  return dayNumberOf(until) > dayNumberOf(today);
}

/**
 * A snooze may end on the date it is about, never after it, or it would hide the reminder past
 * its date. A month-only date counts as its last day.
 */
export function isSnoozeWithinDate(until: CalendarDate, keyDate: DatedKeyDate): boolean {
  return dayNumberOf(until) <= dayNumberOf(lastDayOf(keyDate));
}

/**
 * The handling as it is read: a snooze stored past its date ends on the date instead. Old
 * snoozes need no migration, and a stored row can never hide a reminder past its date.
 */
export function cappedAtItsDate(
  handling: ReminderHandling,
  keyDate: DatedKeyDate,
): ReminderHandling {
  if (handling.status !== 'snoozed' || isSnoozeWithinDate(handling.until, keyDate)) return handling;
  return { status: 'snoozed', until: lastDayOf(keyDate) };
}

/** The day a snooze is holding the reminder back until, or nothing if it is not holding it. */
export function snoozeEndHolding(
  handling: ReminderHandling,
  today: CalendarDate,
  keyDate: DatedKeyDate,
): CalendarDate | undefined {
  const capped = cappedAtItsDate(handling, keyDate);
  if (capped.status !== 'snoozed') return undefined;
  return dayNumberOf(capped.until) > dayNumberOf(today) ? capped.until : undefined;
}

/** The days a snooze may end on: tomorrow at the earliest, the date at the latest. */
export interface SnoozeWindow {
  readonly earliest: CalendarDate;
  readonly latest: CalendarDate;
}

/**
 * Where a snooze of this date may end, or nothing when the date is today or has passed: no day
 * is then both ahead of today and not after the date, so the reminder is handled instead.
 */
export function snoozeWindow(keyDate: DatedKeyDate, today: CalendarDate): SnoozeWindow | undefined {
  const earliest = addCalendarDays(today, 1);
  const latest = lastDayOf(keyDate);
  return dayNumberOf(earliest) <= dayNumberOf(latest) ? { earliest, latest } : undefined;
}

/** Where "Snooze for a week" ends: a week on, or the date itself when a week would pass it. */
export function weekSnoozeEnd(
  keyDate: DatedKeyDate,
  today: CalendarDate,
): CalendarDate | undefined {
  const window = snoozeWindow(keyDate, today);
  if (window === undefined) return undefined;
  const aWeekOn = addCalendarDays(today, WEEK_IN_DAYS);
  return dayNumberOf(aWeekOn) < dayNumberOf(window.latest) ? aWeekOn : window.latest;
}

/** The day "Ask me on…" offers first: the day before the date, or tomorrow if that is sooner. */
export function askAgainDefaultDay(
  keyDate: DatedKeyDate,
  today: CalendarDate,
): CalendarDate | undefined {
  const window = snoozeWindow(keyDate, today);
  if (window === undefined) return undefined;
  const dayBefore = addCalendarDays(window.latest, -1);
  return dayNumberOf(dayBefore) > dayNumberOf(window.earliest) ? dayBefore : window.earliest;
}
