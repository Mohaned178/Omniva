import type { CalendarDate } from '@omniva/domain-types';
import { calendarDateIn } from './calendar-date-in.js';

/** The time zones furthest behind and ahead of UTC (POSIX "Etc" names invert the sign). */
const FURTHEST_BEHIND = 'Etc/GMT+12';
const FURTHEST_AHEAD = 'Etc/GMT-14';

/** The first and last day it is somewhere on Earth at one instant. */
export interface DaysOnEarth {
  readonly earliest: CalendarDate;
  readonly latest: CalendarDate;
}

/**
 * Every day "today" can be for someone at this instant, whatever their time zone: what
 * Omniva's own work across workspaces looks at before each workspace's own day narrows it.
 */
export function daysTodayCanBe(instant: Date): DaysOnEarth {
  return {
    earliest: calendarDateIn(instant, FURTHEST_BEHIND),
    latest: calendarDateIn(instant, FURTHEST_AHEAD),
  };
}
