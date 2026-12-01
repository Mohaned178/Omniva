import { Injectable } from '@nestjs/common';
import type { UpdateWorkspaceSettingsRequest, WorkspaceSettings } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import {
  WORKSPACE_SETTING_COLUMNS,
  storedQuietHoursOf,
  storedSettingsIn,
  type StoredWorkspaceSettings,
} from './stored-notification-times.js';
import { minutesOf, timeOfDayOf } from './time-of-day.js';

/**
 * The workspace's settings for when its members are notified, as a member reads and changes
 * them: its time zone and quiet hours (spec D41, D50). In the MVP every workspace is personal,
 * so these are its one user's own; shared workspaces (stage 2) will need each member's own.
 */
@Injectable()
export class WorkspaceSettingsStore {
  constructor(private readonly database: ScopedDatabase) {}

  async read(access: WorkspaceAccess): Promise<WorkspaceSettings> {
    return settingsOf(
      await this.database.$scopedTransaction(access, (tx) =>
        storedSettingsIn(tx, access.workspaceId),
      ),
    );
  }

  async update(
    access: WorkspaceAccess,
    { timeZone, quietHours, mainCurrency }: UpdateWorkspaceSettingsRequest,
  ): Promise<WorkspaceSettings> {
    const stored = await this.database.$scopedTransaction(access, (tx) =>
      tx.workspace.update({
        where: { id: access.workspaceId },
        data: {
          timeZone,
          quietHoursStartsAt: quietHours === null ? null : minutesOf(quietHours.startsAt),
          quietHoursEndsAt: quietHours === null ? null : minutesOf(quietHours.endsAt),
          ...(mainCurrency !== undefined && { mainCurrency }),
        },
        select: WORKSPACE_SETTING_COLUMNS,
      }),
    );
    return settingsOf(stored);
  }
}

function settingsOf(stored: StoredWorkspaceSettings): WorkspaceSettings {
  const quietHours = storedQuietHoursOf(stored);
  return {
    timeZone: stored.timeZone,
    quietHours:
      quietHours === undefined
        ? null
        : { startsAt: timeOfDayOf(quietHours.startsAt), endsAt: timeOfDayOf(quietHours.endsAt) },
    mainCurrency: stored.mainCurrency,
  };
}
