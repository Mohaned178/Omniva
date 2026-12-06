import { Injectable } from '@nestjs/common';
import { FileRemovals } from '../files/removal/file-removals.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/**
 * A workspace going with everything in it, as User deletion takes it (GLOSSARY.md): its rows
 * go with the workspace's own, and what it keeps in object storage is queued for removal in the
 * same transaction. Its key is shredded before this, by the caller.
 */
@Injectable()
export class WorkspaceDeletion {
  constructor(private readonly files: FileRemovals) {}

  /** Inside the caller's transaction, scoped to the workspace. */
  async deleteIn(transaction: DatabaseTransaction, workspaceId: string): Promise<void> {
    await this.files.removeEverythingOfWorkspaceIn(transaction, workspaceId);
    // Each membership points at its Me record, which may not go while a member still has it.
    await transaction.member.deleteMany({ where: { workspaceId } });
    await transaction.workspace.deleteMany({ where: { id: workspaceId } });
  }
}
