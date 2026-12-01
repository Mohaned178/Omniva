import { Injectable } from '@nestjs/common';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { storedSettingsIn } from './stored-notification-times.js';

/**
 * The currency a workspace's totals are shown in (GLOSSARY.md, Main currency), for the modules
 * that total money. Null until the user chooses one: Omniva does not guess, so nothing is
 * converted until then.
 */
@Injectable()
export class WorkspaceMainCurrency {
  constructor(private readonly database: ScopedDatabase) {}

  async of(workspaceId: string): Promise<string | null> {
    const { mainCurrency } = await this.database.$scopedTransaction({ workspaceId }, (tx) =>
      storedSettingsIn(tx, workspaceId),
    );
    return mainCurrency;
  }
}
