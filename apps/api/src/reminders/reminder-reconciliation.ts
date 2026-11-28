import { Injectable, Logger } from '@nestjs/common';
import { OperationalAlerts } from '../platform/alerts/operational-alerts.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { errorName } from '../platform/errors/error-name.js';
import { ReminderSchedule, type ScheduledNotice } from './reminder-schedule.js';

/** The alert an operator sees when a workspace's schedule had to be repaired. */
const SCHEDULE_REPAIRED_ALERT = 'reminders.schedule-repaired';

/** How a live schedule differed from what its Key dates give, notice by notice. */
interface ScheduleDifferences {
  /** Notices that should be there and were not: each one a reminder about to be missed. */
  readonly missing: number;
  /** Notices there on the wrong day: each one a reminder early, late or lapsed too soon. */
  readonly wrong: number;
  /** Notices there that no Key date gives: each one a wrong reminder waiting. */
  readonly unexpected: number;
}

const NO_DIFFERENCES: ScheduleDifferences = { missing: 0, wrong: 0, unexpected: 0 };

/**
 * The daily reconciliation (ADR 0012; GLOSSARY.md, Reconciliation): for every workspace it
 * rebuilds the expected schedule of due notices from the Key dates, compares it with the live
 * one, repairs any difference and raises an alert for the workspace. Change notifications keep
 * the schedule in step all day; this is the second mechanism that catches what slipped past
 * them, so a single silent failure cannot cost a reminder (spec, M8 hard gate).
 */
@Injectable()
export class ReminderReconciliation {
  private readonly logger = new Logger(ReminderReconciliation.name);

  constructor(
    private readonly database: ScopedDatabase,
    private readonly schedule: ReminderSchedule,
    private readonly alerts: OperationalAlerts,
  ) {}

  async reconcile(): Promise<void> {
    for (const workspaceId of await this.everyWorkspace()) {
      try {
        await this.reconcileWorkspace(workspaceId);
      } catch (error) {
        // One workspace failing must not leave the others unchecked; identifiers only.
        this.logger.error(`Reconciling workspace ${workspaceId} failed: ${errorName(error)}`);
      }
    }
  }

  /** The only look across workspaces: which exist, by id alone (ADR 0021). */
  private async everyWorkspace(): Promise<readonly string[]> {
    const rows = await this.database.$scopedTransaction({ task: 'reminders.reconcile' }, (tx) =>
      tx.workspace.findMany({ select: { id: true }, orderBy: { id: 'asc' } }),
    );
    return rows.map(({ id }) => id);
  }

  private async reconcileWorkspace(workspaceId: string): Promise<void> {
    let differences = NO_DIFFERENCES;
    for (const recordId of await this.recordsToReconcile(workspaceId)) {
      const ofRecord = await this.database.$scopedTransaction({ workspaceId }, (tx) =>
        this.reconcileRecord(tx, workspaceId, recordId),
      );
      differences = sumOf(differences, ofRecord);
    }
    if (!hasDifferences(differences)) return;
    this.alerts.raise({ name: SCHEDULE_REPAIRED_ALERT, details: { workspaceId, ...differences } });
  }

  /** Every record that has Key dates, or due notices, which a record without either should not. */
  private async recordsToReconcile(workspaceId: string): Promise<readonly string[]> {
    const [dated, scheduled] = await this.database.$scopedTransaction({ workspaceId }, (tx) =>
      Promise.all([
        tx.keyDate.findMany({
          where: { workspaceId },
          distinct: ['recordId'],
          select: { recordId: true },
        }),
        tx.reminderNotice.findMany({
          where: { workspaceId },
          distinct: ['recordId'],
          select: { recordId: true },
        }),
      ]),
    );
    return [...new Set([...dated, ...scheduled].map(({ recordId }) => recordId))];
  }

  /**
   * Locks the record's live notices first, waiting for any delivery holding them, so what was
   * delivered is read after it committed and a reminder just sent is not put back.
   */
  private async reconcileRecord(
    tx: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<ScheduleDifferences> {
    const live = await tx.$queryRaw<ScheduledNotice[]>`
      SELECT field_key AS "fieldKey", occurs_on AS "occursOn", days_before AS "daysBefore",
             remind_on AS "remindOn", lapses_on AS "lapsesOn"
      FROM reminder_notice
      WHERE workspace_id = ${workspaceId} AND record_id = ${recordId}
      FOR UPDATE`;
    const expected = await this.schedule.expectedOf(tx, workspaceId, recordId);
    const differences = differencesBetween(expected, live);
    if (hasDifferences(differences)) {
      await this.schedule.replace(tx, workspaceId, recordId, expected);
    }
    return differences;
  }
}

/** A due notice's unique key (ADR 0012): its Key date, the day that date had, and its rule. */
function keyOf({ fieldKey, occursOn, daysBefore }: ScheduledNotice): string {
  return `${fieldKey}:${occursOn.toISOString()}:${String(daysBefore)}`;
}

function isSameDays(a: ScheduledNotice, b: ScheduledNotice): boolean {
  return (
    a.remindOn.getTime() === b.remindOn.getTime() && a.lapsesOn.getTime() === b.lapsesOn.getTime()
  );
}

function differencesBetween(
  expected: readonly ScheduledNotice[],
  live: readonly ScheduledNotice[],
): ScheduleDifferences {
  const liveByKey = new Map(live.map((notice) => [keyOf(notice), notice]));
  const expectedKeys = new Set(expected.map(keyOf));
  const missing = expected.filter((notice) => !liveByKey.has(keyOf(notice))).length;
  const wrong = expected.filter((notice) => {
    const found = liveByKey.get(keyOf(notice));
    return found !== undefined && !isSameDays(found, notice);
  }).length;
  const unexpected = live.filter((notice) => !expectedKeys.has(keyOf(notice))).length;
  return { missing, wrong, unexpected };
}

function hasDifferences({ missing, wrong, unexpected }: ScheduleDifferences): boolean {
  return missing + wrong + unexpected > 0;
}

function sumOf(a: ScheduleDifferences, b: ScheduleDifferences): ScheduleDifferences {
  return {
    missing: a.missing + b.missing,
    wrong: a.wrong + b.wrong,
    unexpected: a.unexpected + b.unexpected,
  };
}
