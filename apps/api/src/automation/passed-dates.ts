import { Injectable, Logger } from '@nestjs/common';
import { calendarDateIn, daysTodayCanBe, outcomeOfPassing } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { errorName } from '../platform/errors/error-name.js';
import { AutomaticRecordChanges } from '../records/automatic-record-changes.js';
import { PassedKeyDates, type KeyDateKey } from '../records/key-dates/passed-key-dates.js';
import { WorkspaceNotificationTimes } from '../workspaces/workspace-notification-times.js';
import { AutomaticChangeLog, type AutomaticChangeToMake } from './automatic-change-log.js';

/**
 * What Omniva does about Key dates once they have passed, in each workspace's own time zone
 * (GLOSSARY.md, Auto-roll, Expired). Each Key date is dealt with in a transaction of its own
 * that locks its record first, so a change the user is making waits or is waited for, and each
 * automatic change is made once per occurrence under its unique key (CODING_STANDARDS §8).
 */
@Injectable()
export class PassedDates {
  private readonly logger = new Logger(PassedDates.name);

  constructor(
    private readonly database: ScopedDatabase,
    private readonly passed: PassedKeyDates,
    private readonly records: AutomaticRecordChanges,
    private readonly changeLog: AutomaticChangeLog,
    private readonly notificationTimes: WorkspaceNotificationTimes,
    private readonly clock: Clock,
  ) {}

  async dealWithPassed(): Promise<void> {
    const now = this.clock.now();
    for (const workspaceId of await this.passed.workspacesWithPassed(daysTodayCanBe(now).latest)) {
      try {
        await this.dealWithPassedIn(workspaceId, now);
      } catch (error) {
        // One workspace failing must not hold up the others; the next check tries again.
        this.logger.error(`Passed dates in workspace ${workspaceId} failed: ${errorName(error)}`);
      }
    }
  }

  private async dealWithPassedIn(workspaceId: string, now: Date): Promise<void> {
    const { timeZone } = await this.notificationTimes.of(workspaceId);
    const today = calendarDateIn(now, timeZone);
    const keyDates = await this.database.$scopedTransaction({ workspaceId }, (tx) =>
      this.passed.passedIn(tx, workspaceId, today),
    );
    for (const keyDate of keyDates) {
      try {
        await this.database.$scopedTransaction({ workspaceId }, (tx) =>
          this.dealWith(tx, workspaceId, keyDate, today),
        );
      } catch (error) {
        // Left for the next check; one record must not hold up the rest. Identifiers only.
        this.logger.error(
          `A passed date of record ${keyDate.recordId} failed: ${errorName(error)}`,
        );
      }
    }
  }

  private async dealWith(
    tx: DatabaseTransaction,
    workspaceId: string,
    key: KeyDateKey,
    today: CalendarDate,
  ): Promise<void> {
    const passed = await this.passed.lockWithPassing(tx, workspaceId, key);
    if (passed === undefined) return;
    const outcome = outcomeOfPassing({
      passing: passed.passing,
      keyDate: passed.keyDate,
      ...(passed.recurrence !== undefined && { recurrence: passed.recurrence }),
      today,
    });
    if (outcome === undefined) return;
    const keyDate = { workspaceId, ...key };
    const occursOn = passed.keyDate.day;
    switch (outcome.passing) {
      case 'next_occurrence':
        await this.records.moveToNextOccurrence(tx, { ...keyDate, to: outcome.to });
        return;
      case 'auto_roll':
        await this.makeOnce(
          tx,
          { ...keyDate, occursOn, kind: 'auto_roll', rolledTo: outcome.to },
          (automaticChangeId) =>
            this.records.rollForward(tx, { ...keyDate, to: outcome.to, automaticChangeId }),
        );
        return;
      case 'expiry': {
        if (passed.lifecycleState === null) throw new Error('Only a record in use expires');
        const replacedState = passed.lifecycleState;
        await this.makeOnce(
          tx,
          { ...keyDate, occursOn, kind: 'expiry', replacedState },
          (automaticChangeId) =>
            this.records.expire(tx, { ...keyDate, replacedState, automaticChangeId }),
        );
        return;
      }
      default: {
        const unknownOutcome: never = outcome;
        throw new Error(`Unknown outcome ${String(unknownOutcome)}`);
      }
    }
  }

  /**
   * Makes an automatic change for the occurrence that passed, once: if one was made for it
   * already, and perhaps undone since, the Key date's passing is cleared instead.
   */
  private async makeOnce(
    tx: DatabaseTransaction,
    change: Omit<AutomaticChangeToMake, 'madeAt'>,
    make: (automaticChangeId: string) => Promise<void>,
  ): Promise<void> {
    const automaticChangeId = await this.changeLog.makeOnce(tx, {
      ...change,
      madeAt: this.clock.now(),
    });
    if (automaticChangeId === undefined) {
      await this.records.clearPassing(tx, change);
      return;
    }
    await make(automaticChangeId);
  }
}
