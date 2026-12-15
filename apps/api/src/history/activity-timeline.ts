import { Injectable } from '@nestjs/common';
import {
  FieldChangeSchema,
  type ActivityAction,
  type StoredActivityEntry,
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

/** A record's Deletion, to note on the timeline. */
export interface TimelineDeletion {
  readonly workspaceId: string;
  readonly recordId: string;
  /** The user who deleted it: only ever a user, never Omniva. */
  readonly actorUserId: string;
  readonly occurredAt: Date;
}

/** An import, or the undoing of one, to note on the timeline: one entry for the whole batch. */
export interface TimelineImport {
  readonly workspaceId: string;
  readonly importBatchId: string;
  readonly action: Extract<ActivityAction, 'imported' | 'import_undone'>;
  readonly actorUserId: string;
  readonly occurredAt: Date;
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

  /**
   * Notes a record's Deletion (ADR 0004): the record's own entries go, and one entry is left
   * that names no record and says only that one was deleted, by whom and when.
   */
  async noteDeletion(transaction: DatabaseTransaction, deletion: TimelineDeletion): Promise<void> {
    const { recordId, ...entry } = deletion;
    await transaction.activityEntry.deleteMany({
      where: { workspaceId: deletion.workspaceId, recordId },
    });
    await transaction.activityEntry.create({ data: { ...entry, action: 'deleted' } });
  }

  /** Notes an import batch, inside the caller's transaction: one entry, whatever its size. */
  async noteImport(transaction: DatabaseTransaction, entry: TimelineImport): Promise<void> {
    await transaction.activityEntry.create({ data: entry });
  }

  /**
   * Whether any of these records has a change on the timeline. A link, or a file attached,
   * is a change, so this also says whether either has happened to the record since it was made.
   */
  async hasChangesAmong(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordIds: readonly string[],
  ): Promise<boolean> {
    const changes = await transaction.activityEntry.count({
      where: { workspaceId, recordId: { in: [...recordIds] } },
    });
    return changes > 0;
  }

  /** The record's latest change, or nothing when it has none. */
  async latestFor(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<StoredActivityEntry | undefined> {
    const entry = await transaction.activityEntry.findFirst({
      where: { workspaceId, recordId },
      orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }],
      select: {
        id: true,
        action: true,
        actorUserId: true,
        occurredAt: true,
        automaticChangeId: true,
        changes: true,
      },
    });
    if (entry === null) return undefined;
    return {
      ...entry,
      occurredAt: entry.occurredAt.toISOString(),
      changes: z.array(FieldChangeSchema).parse(entry.changes),
    };
  }

  /** A record's own changes, oldest first. */
  async entriesFor(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<readonly StoredActivityEntry[]> {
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
   * The workspace's latest changes to records still there, its imports and its Deletions,
   * newest first.
   */
  async page(
    transaction: DatabaseTransaction,
    workspaceId: string,
    limit: number,
  ): Promise<readonly WorkspaceTimelineEntry[]> {
    const entries = await transaction.activityEntry.findMany({
      where: {
        workspaceId,
        OR: [{ recordId: { not: null } }, { importBatchId: { not: null } }, { action: 'deleted' }],
      },
      orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }],
      take: limit,
      select: {
        id: true,
        recordId: true,
        importBatchId: true,
        action: true,
        actorUserId: true,
        occurredAt: true,
        automaticChangeId: true,
      },
    });
    return entries;
  }
}

/**
 * An entry of the workspace's timeline, as History knows it: no title, which is Records'. It is
 * of one record, or of an import batch that made many. A Deletion's entry names neither.
 */
export interface WorkspaceTimelineEntry {
  readonly id: string;
  readonly recordId: string | null;
  readonly importBatchId: string | null;
  readonly action: ActivityAction;
  readonly actorUserId: string | null;
  readonly occurredAt: Date;
  readonly automaticChangeId: string | null;
}
