import { Injectable } from '@nestjs/common';
import { isCoverInForce, overlappingCover, possiblyCoveredBy } from '@omniva/domain-rules';
import type { Coverage } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { CoverRecords, type CoverRecord } from '../records/cover-records.js';

/** The Type of a record that can cover things (Subscriptions & Services). */
const INSURANCE_POLICY_TYPE_KEY = 'insurance_policy';

/** A member seeing what covers an item: Inferred connections, computed when asked, never stored. */
@Injectable()
export class CoverageLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly coverRecords: CoverRecords,
  ) {}

  /**
   * The policies that may cover the item because they cover where it is located, and the
   * policies that each cover the item itself when there are two or more. A policy that ended,
   * expired or was archived gives no cover and is left out.
   */
  async of(access: WorkspaceAccess, recordId: string): Promise<Coverage> {
    const { links, records } = await this.database.$scopedTransaction(access, (transaction) =>
      this.coverRecords.around(transaction, access.workspaceId, recordId),
    );
    const policiesInForce = new Set(
      [...records.values()]
        .filter((record) => record.typeKey === INSURANCE_POLICY_TYPE_KEY && isCoverInForce(record))
        .map(({ id }) => id),
    );
    const named = (id: string): CoverRecord => {
      const record = records.get(id);
      if (record === undefined) throw new Error('A Link names a record that was not read.');
      return record;
    };
    const refOf = (id: string) => ({ id, title: named(id).title });
    return {
      possiblyCoveredBy: possiblyCoveredBy({ itemId: recordId, links, policiesInForce }).map(
        ({ policyId, propertyId }) => ({ policy: refOf(policyId), property: refOf(propertyId) }),
      ),
      overlappingCover: overlappingCover({ itemId: recordId, links, policiesInForce }).map(refOf),
    };
  }
}
