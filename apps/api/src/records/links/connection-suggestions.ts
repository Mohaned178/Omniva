import { Injectable } from '@nestjs/common';
import type { ConnectionSuggestion } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import type { ConnectionSuggestionRule } from './connection-suggestion-rule.js';
import { ConnectionSuggestionRules } from './connection-suggestion-rules.js';
import { LINKED_RECORD_SELECT } from './linked-record-select.js';

/** More candidates than this would be a list to read, not a question to answer. */
const MAX_CANDIDATES_PER_SUGGESTION = 10;

/**
 * The questions Omniva asks as a record is created: which records already there it might link
 * to, by registered rule. Deterministic and explainable (spec G84); it only reads, so nothing
 * is linked until the user confirms (spec G80).
 */
@Injectable()
export class ConnectionSuggestions {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly rules: ConnectionSuggestionRules,
  ) {}

  /** A suggestion for each rule that applies to the Type and has at least one record to offer. */
  async forNewRecordOf(
    access: WorkspaceAccess,
    typeKey: string,
  ): Promise<readonly ConnectionSuggestion[]> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const suggestions: ConnectionSuggestion[] = [];
      for (const rule of this.rules.appliedTo(typeKey)) {
        const candidates = await candidatesFor(transaction, access, rule);
        if (candidates.length === 0) continue;
        suggestions.push({
          ruleId: rule.id,
          relationship: rule.relationship,
          newRecordIs: rule.newRecordIs,
          candidates,
        });
      }
      return suggestions;
    });
  }
}

/** The workspace's records in use of the rule's candidate Types, newest first. */
async function candidatesFor(
  transaction: DatabaseTransaction,
  access: WorkspaceAccess,
  rule: ConnectionSuggestionRule,
) {
  return transaction.record.findMany({
    where: {
      workspaceId: access.workspaceId,
      typeKey: { in: [...rule.candidateTypeKeys] },
      isArchived: false,
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    take: MAX_CANDIDATES_PER_SUGGESTION,
    select: LINKED_RECORD_SELECT,
  });
}
