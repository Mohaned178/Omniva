import { calendarDateIn } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import { useWorkspaceSettings } from '@/components/settings/settings-queries';

/** The zone days are counted in until the user chooses one (the time zone prompt says so). */
const UNSET_TIME_ZONE = 'UTC';

export interface WorkspaceToday {
  /** False until the settings have answered, so nothing is asked of the API in the wrong zone. */
  readonly isReady: boolean;
  readonly timeZone: string;
  readonly now: Date;
  /** Today's calendar day in the workspace's time zone, never the device's. */
  readonly today: CalendarDate;
}

/**
 * "Today" for the Overview: the day it is in the workspace's time zone (CODING_STANDARDS §6;
 * plan §8), with UTC when none is chosen. A settings request that failed counts as answered, so
 * the page still shows, in UTC.
 */
export function useWorkspaceToday(): WorkspaceToday {
  const settings = useWorkspaceSettings();
  const timeZone = settings.data?.timeZone ?? UNSET_TIME_ZONE;
  const now = new Date();
  return {
    isReady: settings.data !== undefined || settings.isError,
    timeZone,
    now,
    today: calendarDateIn(now, timeZone),
  };
}
