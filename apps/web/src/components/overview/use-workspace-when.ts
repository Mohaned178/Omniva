import { useDayWording } from '@/components/ui/use-day-wording';
import { useWorkspaceToday } from './use-workspace-today';

/**
 * Instants in the workspace's time zone and the app's one format, for a page about an account or a
 * record rather than a day: "23 Dec 2026, 23:51", "23 Dec 2026", "23:51". The zone is the
 * workspace's, UTC until one is chosen (CODING_STANDARDS section 6).
 */
export function useWorkspaceWhen() {
  const dates = useDayWording();
  const { timeZone } = useWorkspaceToday();
  return {
    timeZone,
    /** "23 Dec 2026, 23:51". */
    instant: (instant: Date | string): string => dates.instant(instant, timeZone),
    /** "23 Dec 2026", the day the instant falls on. */
    day: (instant: Date | string): string => dates.dayOf(instant, timeZone),
    /** "23:51". */
    time: (instant: string): string => dates.time(instant, timeZone),
  };
}
