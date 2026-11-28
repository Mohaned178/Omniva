import { Injectable } from '@nestjs/common';
import type { NotificationTimes } from '@omniva/domain-rules';
import type { UpdateWorkspaceSettingsRequest, WorkspaceSettings } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { WorkspaceNotFound } from './errors/workspace-not-found.js';
import { minutesOf, timeOfDayOf } from './time-of-day.js';

/** Days are counted in UTC until the user chooses a time zone. */
const TIME_ZONE_UNTIL_CHOSEN = 'UTC';

const SETTINGS_COLUMNS = {
  timeZone: true,
  quietHoursStartsAt: true,
  quietHoursEndsAt: true,
} as const;

interface StoredSettings {
  readonly timeZone: string | null;
  readonly quietHoursStartsAt: number | null;
  readonly quietHoursEndsAt: number | null;
}

/**
 * The workspace's settings for when its members are notified: its time zone and quiet hours
 * (spec D41, D50). In the MVP every workspace is personal, so these are its one user's own;
 * shared workspaces (stage 2) will need each member's own.
 */
@Injectable()
export class WorkspaceSettingsStore {
  constructor(private readonly database: ScopedDatabase) {}

  async read(access: WorkspaceAccess): Promise<WorkspaceSettings> {
    return settingsOf(
      await this.database.$scopedTransaction(access, (tx) => storedIn(tx, access.workspaceId)),
    );
  }

  async update(
    access: WorkspaceAccess,
    { timeZone, quietHours }: UpdateWorkspaceSettingsRequest,
  ): Promise<WorkspaceSettings> {
    const stored = await this.database.$scopedTransaction(access, (tx) =>
      tx.workspace.update({
        where: { id: access.workspaceId },
        data: {
          timeZone,
          quietHoursStartsAt: quietHours === null ? null : minutesOf(quietHours.startsAt),
          quietHoursEndsAt: quietHours === null ? null : minutesOf(quietHours.endsAt),
        },
        select: SETTINGS_COLUMNS,
      }),
    );
    return settingsOf(stored);
  }

  /** When the workspace's members may be notified, for Omniva's own work on it. */
  async notificationTimesOf(workspaceId: string): Promise<NotificationTimes> {
    const stored = await this.database.$scopedTransaction({ workspaceId }, (tx) =>
      storedIn(tx, workspaceId),
    );
    const { timeZone, quietHoursStartsAt: startsAt, quietHoursEndsAt: endsAt } = stored;
    return {
      timeZone: timeZone ?? TIME_ZONE_UNTIL_CHOSEN,
      quietHours: startsAt === null || endsAt === null ? undefined : { startsAt, endsAt },
    };
  }
}

async function storedIn(tx: DatabaseTransaction, workspaceId: string): Promise<StoredSettings> {
  const stored = await tx.workspace.findUnique({
    where: { id: workspaceId },
    select: SETTINGS_COLUMNS,
  });
  // The gate found the membership a moment ago, so the workspace has been deleted since.
  if (!stored) throw new WorkspaceNotFound('No such workspace.');
  return stored;
}

function settingsOf({
  timeZone,
  quietHoursStartsAt: startsAt,
  quietHoursEndsAt: endsAt,
}: StoredSettings): WorkspaceSettings {
  return {
    timeZone,
    quietHours:
      startsAt === null || endsAt === null
        ? null
        : { startsAt: timeOfDayOf(startsAt), endsAt: timeOfDayOf(endsAt) },
  };
}
