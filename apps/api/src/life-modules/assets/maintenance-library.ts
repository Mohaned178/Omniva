import { Injectable } from '@nestjs/common';
import type { LogMaintenanceRequest, MaintenanceLogged, RecordView } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { RecordLinks } from '../../records/links/record-links.js';
import { PERSON_TYPE_KEY } from '../../records/person-type.js';
import { RecordChanges } from '../../records/record-changes.js';
import { RecordLookup } from '../../records/record-lookup.js';
import { MAINTENANCE_TYPE_KEY } from './assets-pack.js';
import { NotAPerson } from './errors/not-a-person.js';
import { ItemRecords } from './item-records.js';

const COST_TYPE_KEY = 'cost';

/**
 * A member logging work done to an Item, with what it cost (spec H2 95, GLOSSARY.md,
 * Maintenance). The work, its cost and their links are saved together or not at all.
 */
@Injectable()
export class MaintenanceLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changes: RecordChanges,
    private readonly links: RecordLinks,
    private readonly items: ItemRecords,
    private readonly lookup: RecordLookup,
  ) {}

  async log(
    access: WorkspaceAccess,
    itemId: string,
    request: LogMaintenanceRequest,
  ): Promise<MaintenanceLogged> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      await this.items.itemIn(transaction, access, itemId);
      if (request.doneById !== undefined) {
        await this.assertPerson(transaction, access, request.doneById);
      }
      const maintenance = await this.changes.createIn(transaction, access, {
        typeKey: MAINTENANCE_TYPE_KEY,
        title: request.title,
        fields: {
          kind: request.kind,
          doneOn: request.doneOn,
          ...(request.details !== undefined && { details: request.details }),
        },
      });
      await this.links.createIn(transaction, access, maintenance.id, {
        toRecordId: itemId,
        relationship: 'maintains',
      });
      if (request.doneById !== undefined) {
        await this.links.createIn(transaction, access, maintenance.id, {
          toRecordId: request.doneById,
          relationship: 'involves',
        });
      }
      const cost = await this.recordCost(transaction, access, { itemId, maintenance, request });
      return { maintenance, cost };
    });
  }

  /** What the work cost is a Money record that costs the Item, and the work too. */
  private async recordCost(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    {
      itemId,
      maintenance,
      request: { cost, kind, doneOn },
    }: {
      readonly itemId: string;
      readonly maintenance: RecordView;
      readonly request: LogMaintenanceRequest;
    },
  ): Promise<RecordView | null> {
    if (cost === undefined) return null;
    const money = await this.changes.createIn(transaction, access, {
      typeKey: COST_TYPE_KEY,
      title: maintenance.title,
      fields: {
        amount: cost.minorUnits,
        currency: cost.currency,
        spentOn: doneOn,
        category: kind,
      },
    });
    for (const toRecordId of [itemId, maintenance.id]) {
      await this.links.createIn(transaction, access, money.id, {
        toRecordId,
        relationship: 'costs',
      });
    }
    return money;
  }

  private async assertPerson(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    personId: string,
  ): Promise<void> {
    const { record } = await this.lookup.inTransaction(transaction, access, personId);
    if (record.typeKey !== PERSON_TYPE_KEY)
      throw new NotAPerson('Only a Person can have done the work.');
  }
}
