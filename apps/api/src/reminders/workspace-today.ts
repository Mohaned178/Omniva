import { Injectable } from '@nestjs/common';
import { calendarDateIn } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import { Clock } from '../platform/clock/clock.js';
import { WorkspaceSettingsStore } from '../workspaces/workspace-settings-store.js';

/**
 * "Today" for a workspace's reminders: the day its time zone counts now (GLOSSARY.md, Time
 * zone). Key dates have no time of their own, so this decides the day each reminder comes.
 */
@Injectable()
export class WorkspaceToday {
  constructor(
    private readonly settings: WorkspaceSettingsStore,
    private readonly clock: Clock,
  ) {}

  async of(workspaceId: string): Promise<CalendarDate> {
    const { timeZone } = await this.settings.notificationTimesOf(workspaceId);
    return calendarDateIn(this.clock.now(), timeZone);
  }
}
