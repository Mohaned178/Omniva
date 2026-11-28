import { Injectable } from '@nestjs/common';
import { calendarDateIn } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import { Clock } from '../platform/clock/clock.js';
import { WorkspaceNotificationTimes } from '../workspaces/workspace-notification-times.js';

/**
 * "Today" for a workspace's reminders: the day its time zone counts now (GLOSSARY.md, Time
 * zone). Key dates have no time of their own, so this decides the day each reminder comes.
 */
@Injectable()
export class WorkspaceToday {
  constructor(
    private readonly notificationTimes: WorkspaceNotificationTimes,
    private readonly clock: Clock,
  ) {}

  async of(workspaceId: string): Promise<CalendarDate> {
    const { timeZone } = await this.notificationTimes.of(workspaceId);
    return calendarDateIn(this.clock.now(), timeZone);
  }
}
