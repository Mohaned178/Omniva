import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import type { ConnectionSuggestionRule } from './connection-suggestion-rule.js';

/** A record that a connection suggestion rule would ask the user to connect. */
export interface UnconnectedRecord {
  readonly id: string;
  readonly title: string;
}

/**
 * Records core's interface for the digest's connection suggestions: the records the rule
 * applies to that still have no Link of its kind to a record it may link to, while there is
 * such a record to offer. It only reads; nothing is linked until the user confirms (spec G80).
 */
@Injectable()
export class UnconnectedRecords {
  /** Records in use created since the given moment, oldest first. */
  async forRule(
    transaction: DatabaseTransaction,
    workspaceId: string,
    rule: ConnectionSuggestionRule,
    createdSince: Date,
  ): Promise<readonly UnconnectedRecord[]> {
    const hasCandidates = await transaction.record.count({
      where: { workspaceId, typeKey: { in: [...rule.candidateTypeKeys] }, isArchived: false },
    });
    if (hasCandidates === 0) return [];
    const records = await transaction.record.findMany({
      where: {
        workspaceId,
        typeKey: { in: [...rule.newTypeKeys] },
        isArchived: false,
        createdAt: { gte: createdSince },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, title: true },
    });
    const connected = await this.alreadyConnected(transaction, workspaceId, rule, records);
    return records.filter(({ id }) => !connected.has(id));
  }

  private async alreadyConnected(
    transaction: DatabaseTransaction,
    workspaceId: string,
    rule: ConnectionSuggestionRule,
    records: readonly UnconnectedRecord[],
  ): Promise<ReadonlySet<string>> {
    const ids = records.map(({ id }) => id);
    const isFrom = rule.newRecordIs === 'from';
    const links = await transaction.link.findMany({
      where: {
        workspaceId,
        relationship: rule.relationship,
        ...(isFrom
          ? { fromRecordId: { in: ids }, to: { typeKey: { in: [...rule.candidateTypeKeys] } } }
          : { toRecordId: { in: ids }, from: { typeKey: { in: [...rule.candidateTypeKeys] } } }),
      },
      select: { fromRecordId: true, toRecordId: true },
    });
    return new Set(
      links.map(({ fromRecordId, toRecordId }) => (isFrom ? fromRecordId : toRecordId)),
    );
  }
}
