import { Injectable } from '@nestjs/common';
import { isRoleAtLeast } from '@omniva/domain-rules';
import type { MemberRole, RecordView } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { isStillExpired, isStillRolledTo } from '../records/still-undoable.js';
import { UndoableAutomaticChanges } from '../records/undoable-automatic-changes.js';
import { AutomaticChangeLog } from './automatic-change-log.js';
import { UNDO_MINIMUM_ROLE } from './undo-minimum-role.js';

/** Automation's answer to Records: which automatic changes can still be undone (spec D55). */
@Injectable()
export class UndoableChanges extends UndoableAutomaticChanges {
  constructor(private readonly changeLog: AutomaticChangeLog) {
    super();
  }

  async among(
    transaction: DatabaseTransaction,
    workspaceId: string,
    role: MemberRole,
    record: Pick<RecordView, 'fields' | 'lifecycleState'>,
    ids: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (!isRoleAtLeast(role, UNDO_MINIMUM_ROLE)) return new Set();
    const changes = await this.changeLog.notUndoneDetailsAmong(transaction, workspaceId, ids);
    return new Set(
      changes
        .filter(({ kind, fieldKey, rolledTo }) =>
          kind === 'auto_roll'
            ? rolledTo !== undefined && isStillRolledTo(record.fields, fieldKey, rolledTo)
            : isStillExpired(record.lifecycleState),
        )
        .map(({ id }) => id),
    );
  }
}
