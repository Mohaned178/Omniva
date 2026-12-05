import { Injectable } from '@nestjs/common';
import {
  RelationshipSchema,
  TypeDefinitionSchema,
  type RecordView,
  type Relationship,
  type TypeDefinition,
} from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordViews } from './record-views.js';
import { STORED_RECORD_SELECT } from './stored-record.js';

/** A Link as a Full export holds it. */
export interface ExportedLinkRow {
  readonly id: string;
  readonly fromRecordId: string;
  readonly toRecordId: string;
  readonly relationship: Relationship;
  readonly createdAt: Date;
}

/** Everything of the workspace's that Records core holds, for a Full export (GLOSSARY.md). */
export interface RecordsExport {
  /** The Types the workspace made itself; the built-in ones are Omniva's own. */
  readonly customTypes: readonly TypeDefinition[];
  /** Every record, archived and disposed ones too, with its Sensitive fields opened. */
  readonly records: readonly RecordView[];
  readonly links: readonly ExportedLinkRow[];
}

/**
 * Records core's interface for the Full export (CODING_STANDARDS §3, interface segregation):
 * all of a workspace's records, links and own Types in the caller's scoped transaction. It
 * reads the records themselves, never what is derived from them (ADR 0008).
 */
@Injectable()
export class RecordExport {
  constructor(private readonly views: RecordViews) {}

  async allIn(transaction: DatabaseTransaction, workspaceId: string): Promise<RecordsExport> {
    const [customTypes, records, links] = await Promise.all([
      transaction.customType.findMany({
        where: { workspaceId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { definition: true },
      }),
      transaction.record.findMany({
        where: { workspaceId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: STORED_RECORD_SELECT,
      }),
      transaction.link.findMany({
        where: { workspaceId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          fromRecordId: true,
          toRecordId: true,
          relationship: true,
          createdAt: true,
        },
      }),
    ]);
    return {
      customTypes: customTypes.map(({ definition }) => TypeDefinitionSchema.parse(definition)),
      records: await this.views.allOf(transaction, workspaceId, records),
      links: links.map((link) => ({
        ...link,
        relationship: RelationshipSchema.parse(link.relationship),
      })),
    };
  }
}
