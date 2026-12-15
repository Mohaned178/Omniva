import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { WorkspaceNotFound } from './errors/workspace-not-found.js';

/** Days are counted in this time zone until the user chooses one, as for Omniva's own work. */
export const TIME_ZONE_UNTIL_CHOSEN = 'UTC';

/** The columns that say when a workspace's members are notified. */
export const NOTIFICATION_TIME_COLUMNS = {
  timeZone: true,
  quietHoursStartsAt: true,
  quietHoursEndsAt: true,
} as const;

/** The columns the settings endpoint reads: when members are notified, and the main currency. */
export const WORKSPACE_SETTING_COLUMNS = {
  ...NOTIFICATION_TIME_COLUMNS,
  mainCurrency: true,
} as const;

/** A workspace's time zone and quiet hours as stored: quiet hours in minutes after midnight. */
export interface StoredNotificationTimes {
  readonly timeZone: string | null;
  readonly quietHoursStartsAt: number | null;
  readonly quietHoursEndsAt: number | null;
}

/** Everything the settings endpoint shows, as stored. */
export interface StoredWorkspaceSettings extends StoredNotificationTimes {
  readonly mainCurrency: string | null;
}

/** Quiet hours as stored, or undefined when the user keeps none. */
export function storedQuietHoursOf({
  quietHoursStartsAt: startsAt,
  quietHoursEndsAt: endsAt,
}: StoredNotificationTimes): { readonly startsAt: number; readonly endsAt: number } | undefined {
  return startsAt === null || endsAt === null ? undefined : { startsAt, endsAt };
}

export async function storedSettingsIn(
  tx: DatabaseTransaction,
  workspaceId: string,
): Promise<StoredWorkspaceSettings> {
  const stored = await tx.workspace.findUnique({
    where: { id: workspaceId },
    select: WORKSPACE_SETTING_COLUMNS,
  });
  // The caller found the workspace a moment ago, so it has been deleted since.
  if (!stored) throw new WorkspaceNotFound('No such workspace.');
  return stored;
}

export async function storedNotificationTimesIn(
  tx: DatabaseTransaction,
  workspaceId: string,
): Promise<StoredNotificationTimes> {
  const stored = await tx.workspace.findUnique({
    where: { id: workspaceId },
    select: NOTIFICATION_TIME_COLUMNS,
  });
  // The caller found the workspace a moment ago, so it has been deleted since.
  if (!stored) throw new WorkspaceNotFound('No such workspace.');
  return stored;
}
