import { Injectable } from '@nestjs/common';
import {
  calendarDateOf,
  dayNumberOf,
  isoDayOf,
  lastDayOf,
  parseRecurrenceRule,
  type DatedKeyDate,
  type KeyDatePassing,
  type Recurrence,
} from '@omniva/domain-rules';
import type { CalendarDate, LifecycleState } from '@omniva/schemas';
import { Prisma } from '../../generated/prisma/client.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';

/** One of a record's Key dates, by its keys. */
export interface KeyDateKey {
  readonly recordId: string;
  readonly fieldKey: string;
}

/** A Key date that has passed, with what its passing calls for (GLOSSARY.md, Auto-roll, Expired). */
export interface PassedKeyDate extends KeyDateKey {
  readonly passing: KeyDatePassing;
  readonly keyDate: DatedKeyDate;
  readonly recurrence: Recurrence | undefined;
  /** The record's lifecycle state now, which an expiry replaces. */
  readonly lifecycleState: LifecycleState | null;
}

/**
 * The Key dates whose last day has ended by the given day, and that still call for something:
 * a month-only date passes once its whole month has.
 */
function passedBy(today: CalendarDate): Prisma.Sql {
  const day = isoDayOf(today);
  return Prisma.sql`passing IS NOT NULL AND (
    (precision = 'exact' AND date < ${day}::date)
    OR (precision = 'month' AND (date + interval '1 month')::date <= ${day}::date))`;
}

/**
 * Records core's interface for finding the Key dates that have passed, for Automation
 * (CODING_STANDARDS §3, interface segregation).
 */
@Injectable()
export class PassedKeyDates {
  constructor(private readonly database: ScopedDatabase) {}

  /**
   * The only look across workspaces: which have a Key date that has passed on the latest day it
   * is anywhere now, by id alone (ADR 0021). Each workspace's own time zone then decides.
   */
  async workspacesWithPassed(latestToday: CalendarDate): Promise<readonly string[]> {
    const rows = await this.database.$scopedTransaction({ task: 'automation.find-passed' }, (tx) =>
      tx.$queryRaw<{ workspaceId: string }[]>`
        SELECT DISTINCT workspace_id AS "workspaceId" FROM key_date
        WHERE ${passedBy(latestToday)}
        ORDER BY workspace_id`,
    );
    return rows.map(({ workspaceId }) => workspaceId);
  }

  /** The workspace's Key dates that have passed by its own today, earliest first. */
  async passedIn(
    transaction: DatabaseTransaction,
    workspaceId: string,
    today: CalendarDate,
  ): Promise<readonly KeyDateKey[]> {
    return transaction.$queryRaw<KeyDateKey[]>`
      SELECT record_id AS "recordId", field_key AS "fieldKey" FROM key_date
      WHERE workspace_id = ${workspaceId} AND ${passedBy(today)}
      ORDER BY date, record_id, field_key`;
  }

  /**
   * Locks the record, waiting for any change in progress on it, then reads the Key date as it
   * is now: what its passing calls for, if it has still passed and still calls for something.
   */
  async lockIfPassed(
    transaction: DatabaseTransaction,
    workspaceId: string,
    { recordId, fieldKey }: KeyDateKey,
    today: CalendarDate,
  ): Promise<PassedKeyDate | undefined> {
    const [record] = await transaction.$queryRaw<{ lifecycleState: LifecycleState | null }[]>`
      SELECT lifecycle_state AS "lifecycleState" FROM record
      WHERE workspace_id = ${workspaceId} AND id = ${recordId} FOR UPDATE`;
    if (record === undefined) return undefined;
    const row = await transaction.keyDate.findFirst({
      where: { workspaceId, recordId, fieldKey },
      select: {
        precision: true,
        date: true,
        passing: true,
        recurrenceRule: true,
        recurrenceStartsOn: true,
      },
    });
    if (!row || row.passing === null || row.date === null || row.precision === 'missing') {
      return undefined;
    }
    const keyDate: DatedKeyDate = { precision: row.precision, day: calendarDateOf(row.date) };
    if (dayNumberOf(lastDayOf(keyDate)) >= dayNumberOf(today)) return undefined;
    return {
      recordId,
      fieldKey,
      passing: row.passing,
      keyDate,
      recurrence: recurrenceOf(row),
      lifecycleState: record.lifecycleState,
    };
  }
}

function recurrenceOf(row: {
  readonly recurrenceRule: string | null;
  readonly recurrenceStartsOn: Date | null;
}): Recurrence | undefined {
  if (row.recurrenceRule === null || row.recurrenceStartsOn === null) return undefined;
  const rule = parseRecurrenceRule(row.recurrenceRule);
  if (rule === undefined) throw new Error('A stored recurrence rule could not be read');
  return { rule, startsOn: calendarDateOf(row.recurrenceStartsOn) };
}
