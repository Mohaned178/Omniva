import { Injectable } from '@nestjs/common';
import { calendarDateOf } from '@omniva/domain-rules';
import type { CalendarDate, LifecycleState } from '@omniva/schemas';
import type { AutomaticChangeKind } from '../generated/prisma/client.js';
import { dateColumnOf } from '../platform/database/date-column.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** An automatic change Omniva is about to make, for the occurrence of a Key date that passed. */
export interface AutomaticChangeToMake {
  readonly workspaceId: string;
  readonly recordId: string;
  readonly fieldKey: string;
  /** The day the Key date had when it passed. */
  readonly occursOn: CalendarDate;
  readonly kind: AutomaticChangeKind;
  readonly rolledTo?: CalendarDate;
  readonly replacedState?: LifecycleState;
  readonly madeAt: Date;
}

/** An automatic change as it was made, for undoing it. */
export interface MadeAutomaticChange {
  readonly id: string;
  readonly recordId: string;
  readonly fieldKey: string;
  readonly occursOn: CalendarDate;
  readonly kind: AutomaticChangeKind;
  readonly rolledTo: CalendarDate | undefined;
  readonly replacedState: LifecycleState | undefined;
  readonly isUndone: boolean;
}

/**
 * Automation's own record of the automatic changes it has made (GLOSSARY.md, Automatic change),
 * each under its unique key: the record, its Key date, the occurrence that passed and the kind
 * of change. That key is what makes each change happen once, and an undone one never again.
 */
@Injectable()
export class AutomaticChangeLog {
  /**
   * Records the change, inside the caller's transaction, unless one was made for this
   * occurrence already. Resolves to its id, for the change to be made under; undefined when
   * it was made before, whether or not it has been undone since.
   */
  async makeOnce(
    transaction: DatabaseTransaction,
    { occursOn, rolledTo, replacedState, ...change }: AutomaticChangeToMake,
  ): Promise<string | undefined> {
    const [made] = await transaction.automaticChange.createManyAndReturn({
      data: {
        ...change,
        occursOn: dateColumnOf(occursOn),
        rolledTo: rolledTo === undefined ? null : dateColumnOf(rolledTo),
        replacedState: replacedState ?? null,
      },
      skipDuplicates: true,
      select: { id: true },
    });
    return made?.id;
  }

  /**
   * The automatic change in the workspace, locked until the caller commits so two undos of it
   * cannot both go through; undefined when the workspace has none by that id.
   */
  async lock(
    transaction: DatabaseTransaction,
    workspaceId: string,
    id: string,
  ): Promise<MadeAutomaticChange | undefined> {
    const [row] = await transaction.$queryRaw<
      {
        id: string;
        recordId: string;
        fieldKey: string;
        occursOn: Date;
        kind: AutomaticChangeKind;
        rolledTo: Date | null;
        replacedState: LifecycleState | null;
        undoneAt: Date | null;
      }[]
    >`
      SELECT id, record_id AS "recordId", field_key AS "fieldKey", occurs_on AS "occursOn",
             kind, rolled_to AS "rolledTo", replaced_state AS "replacedState",
             undone_at AS "undoneAt"
      FROM automatic_change
      WHERE workspace_id = ${workspaceId} AND id = ${id}
      FOR UPDATE`;
    if (row === undefined) return undefined;
    return {
      id: row.id,
      recordId: row.recordId,
      fieldKey: row.fieldKey,
      occursOn: calendarDateOf(row.occursOn),
      kind: row.kind,
      rolledTo: row.rolledTo === null ? undefined : calendarDateOf(row.rolledTo),
      replacedState: row.replacedState ?? undefined,
      isUndone: row.undoneAt !== null,
    };
  }

  /** Which of the automatic changes, by id, the workspace has not undone yet. */
  async notUndoneAmong(
    transaction: DatabaseTransaction,
    workspaceId: string,
    ids: readonly string[],
  ): Promise<ReadonlySet<string>> {
    const changes = await transaction.automaticChange.findMany({
      where: { workspaceId, id: { in: [...ids] }, undoneAt: null },
      select: { id: true },
    });
    return new Set(changes.map(({ id }) => id));
  }

  /** The not-yet-undone changes among these ids, with what each did, for judging if it can be undone. */
  async notUndoneDetailsAmong(
    transaction: DatabaseTransaction,
    workspaceId: string,
    ids: readonly string[],
  ): Promise<
    readonly {
      readonly id: string;
      readonly kind: AutomaticChangeKind;
      readonly fieldKey: string;
      readonly rolledTo: CalendarDate | undefined;
    }[]
  > {
    if (ids.length === 0) return [];
    const changes = await transaction.automaticChange.findMany({
      where: { workspaceId, id: { in: [...ids] }, undoneAt: null },
      select: { id: true, kind: true, fieldKey: true, rolledTo: true },
    });
    return changes.map(({ rolledTo, ...change }) => ({
      ...change,
      rolledTo: rolledTo === null ? undefined : calendarDateOf(rolledTo),
    }));
  }

  /** Marks the change undone; its unique key stays, so Omniva never makes it again. */
  async markUndone(transaction: DatabaseTransaction, id: string, at: Date): Promise<void> {
    await transaction.automaticChange.update({ where: { id }, data: { undoneAt: at } });
  }
}
