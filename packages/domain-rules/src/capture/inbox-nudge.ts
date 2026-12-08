import { calendarDateIn } from '../calendar/calendar-date-in.js';
import { dayNumberOf } from '../calendar/day-number.js';

/** How many calendar days a capture waits before the Overview nudges about the Inbox (story 146). */
const INBOX_NUDGE_AFTER_DAYS = 3;

/**
 * Whether the Overview shows its Inbox nudge: at least one waiting capture was captured three or
 * more calendar days ago, counted on the calendar of the workspace's time zone (GLOSSARY.md,
 * Inbox nudge). With nothing waiting, or only fresh captures, it says nothing.
 */
export function shouldNudgeAboutInbox(
  waiting: readonly { readonly capturedAt: string }[],
  now: Date,
  timeZone: string,
): boolean {
  const today = dayNumberOf(calendarDateIn(now, timeZone));
  return waiting.some(
    ({ capturedAt }) =>
      today - dayNumberOf(calendarDateIn(new Date(capturedAt), timeZone)) >= INBOX_NUDGE_AFTER_DAYS,
  );
}
