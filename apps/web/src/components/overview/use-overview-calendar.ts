import { addCalendarDays, isoDayOf } from '@omniva/domain-rules';
import { useCalendar } from './overview-queries';
import { useWorkspaceToday } from './use-workspace-today';

/**
 * How far ahead the Overview reads the calendar, in days: twelve weeks, which the 14-day strip
 * takes its first fortnight from and the area cards' 12-week strips will take all of.
 */
const OVERVIEW_CALENDAR_DAYS = 83;

/**
 * The page's one calendar request: today to twelve weeks on, counted from the workspace's own
 * today. It waits for the workspace's settings, so it is asked once, in the right zone, rather
 * than in UTC first and again once the zone is known.
 */
export function useOverviewCalendar() {
  const { isReady, today } = useWorkspaceToday();
  const calendar = useCalendar(
    {
      from: isoDayOf(today),
      to: isoDayOf(addCalendarDays(today, OVERVIEW_CALENDAR_DAYS)),
    },
    { isEnabled: isReady },
  );
  return calendar;
}
