import { Injectable } from '@nestjs/common';
import type { LifecycleState } from '@omniva/schemas';
import type { CalendarDate } from '@omniva/schemas';
import type { AutomaticChangeKind } from '../generated/prisma/client.js';
import { dateColumnOf } from '../platform/database/date-column.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** An automatic change Omniva is about to make, for the occurrence of a Key date that passed. */
interface AutomaticChangeToMake {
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
}
