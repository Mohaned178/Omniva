import { Injectable } from '@nestjs/common';
import {
  FieldChangeSchema,
  type ActivityAction,
  type ActivityEntry,
  type FieldChange,
} from '@omniva/schemas';
import { z } from 'zod';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** A change to one record, to note on the timeline. */
export interface TimelineChange {
  readonly workspaceId: string;
  readonly recordId: string;
  readonly action: ActivityAction;
  /** The user who made the change; null when Omniva made it. */
  readonly actorUserId: string | null;
  readonly occurredAt: Date;
  /** The automatic change this entry made or undid (GLOSSARY.md, Automatic change). */
  readonly automaticChangeId?: string;
  /** What the change altered, before and after; none when nothing it altered is shown. */
  readonly changes?: readonly FieldChange[];
}

/**
 * History's interface to the Activity Timeline (GLOSSARY.md). Every method works inside the
 * caller's workspace-scoped transaction, so an entry is saved with the change it describes or
 * not at all (ADR 0008).
 */
@Injectable()
export class ActivityTimeline {
  async note(transaction: DatabaseTransaction, change: TimelineChange): Promise<void> {
    const { changes = [], ...entry } = change;
    await transaction.activityEntry.create({ data: { ...entry, changes: [...changes] } });
  }

  /** A record's own changes, oldest first. */
  async entriesFor(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<readonly ActivityEntry[]> {
    const entries = await transaction.activityEntry.findMany({
      where: { workspaceId, recordId },
      orderBy: [{ occurredAt: 'asc' }, { recordedAt: 'asc' }],
      select: {
        id: true,
        action: true,
        actorUserId: true,
        occurredAt: true,
        automaticChangeId: true,
        changes: true,
      },
    });
    return entries.map(({ changes, ...entry }) => ({
      ...entry,
      occurredAt: entry.occurredAt.toISOString(),
      changes: z.array(FieldChangeSchema).parse(changes),
    }));
  }

  /**
   * The workspace's latest changes to records still there, newest first, each with whether its
   * automatic change can still be undone.
   */
  async page(
    transaction: DatabaseTransaction,
    workspaceId: string,
    limit: number,
  ): Promise<readonly WorkspaceTimelineEntry[]> {
    const entries = await transaction.activityEntry.findMany({
      where: { workspaceId, recordId: { not: null } },
      orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }],
      take: limit,
      select: {
        id: true,
        recordId: true,
        action: true,
        actorUserId: true,
        occurredAt: true,
        automaticChangeId: true,
        automaticChange: { select: { undoneAt: true } },
      },
    });
    return entries.flatMap(({ recordId, automaticChange, ...entry }) =>
      recordId === null
        ? []
        : [{ ...entry, recordId, isUndoable: isUndoable(entry.action, automaticChange) }],
    );
  }

  /** The workspace's latest changes to records still there, newest first. */
  async latest(
    transaction: DatabaseTransaction,
    workspaceId: string,
    limit: number,
  ): Promise<readonly WorkspaceChange[]> {
    const entries = await transaction.activityEntry.findMany({
      where: { workspaceId, recordId: { not: null } },
      orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }],
      take: limit,
      select: { recordId: true, action: true, actorUserId: true, occurredAt: true },
    });
    return entries.flatMap(({ recordId, ...entry }) =>
      recordId === null ? [] : [{ recordId, ...entry }],
    );
  }
}

/** A change to a record somewhere in the workspace. */
export interface WorkspaceChange {
  readonly recordId: string;
  readonly action: ActivityAction;
  /** The user who made it; null when Omniva made it. */
  readonly actorUserId: string | null;
  readonly occurredAt: Date;
}

/** An entry of the workspace's timeline, as History knows it: no title, which is Records'. */
export interface WorkspaceTimelineEntry {
  readonly id: string;
  readonly recordId: string;
  readonly action: ActivityAction;
  readonly actorUserId: string | null;
  readonly occurredAt: Date;
  readonly automaticChangeId: string | null;
  readonly isUndoable: boolean;
}

/** Only the change Omniva made can be undone, and once. The user's own undo cannot be. */
function isUndoable(action: ActivityAction, change: { readonly undoneAt: Date | null } | null) {
  return change !== null && change.undoneAt === null && action !== 'undone';
}
