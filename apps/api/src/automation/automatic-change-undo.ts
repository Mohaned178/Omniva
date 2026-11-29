import { Injectable } from '@nestjs/common';
import type { RecordView } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { AutomaticRecordChanges } from '../records/automatic-record-changes.js';
import { AutomaticChangeLog, type MadeAutomaticChange } from './automatic-change-log.js';
import { AutomaticChangeNotFound } from './errors/automatic-change-not-found.js';
import { AutomaticChangeUndone } from './errors/automatic-change-undone.js';

/**
 * A member undoing one of Omniva's automatic changes (GLOSSARY.md, Automatic change; spec D55):
 * the record goes back to what it was, as the member's own change, and the change stays on
 * record as undone so Omniva never makes it again for that occurrence.
 */
@Injectable()
export class AutomaticChangeUndo {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changeLog: AutomaticChangeLog,
    private readonly records: AutomaticRecordChanges,
    private readonly clock: Clock,
  ) {}

  async undo(access: WorkspaceAccess, automaticChangeId: string): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const change = await this.changeLog.lock(transaction, access.workspaceId, automaticChangeId);
      if (change === undefined) throw new AutomaticChangeNotFound('No such automatic change.');
      if (change.isUndone) throw new AutomaticChangeUndone('The change was undone already.');
      const record = await this.undoChange(transaction, access, change);
      await this.changeLog.markUndone(transaction, change.id, this.clock.now());
      return record;
    });
  }

  private async undoChange(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    change: MadeAutomaticChange,
  ): Promise<RecordView> {
    switch (change.kind) {
      case 'auto_roll':
        if (change.rolledTo === undefined) throw new Error('An auto-roll has no day it rolled to');
        return this.records.undoRoll(transaction, access, {
          recordId: change.recordId,
          fieldKey: change.fieldKey,
          from: change.occursOn,
          to: change.rolledTo,
          automaticChangeId: change.id,
        });
      case 'expiry':
        if (change.replacedState === undefined) throw new Error('An expiry replaced no state');
        return this.records.undoExpiry(transaction, access, {
          recordId: change.recordId,
          fieldKey: change.fieldKey,
          replacedState: change.replacedState,
          automaticChangeId: change.id,
        });
      default: {
        const unknownKind: never = change.kind;
        throw new Error(`Unknown automatic change ${String(unknownKind)}`);
      }
    }
  }
}
