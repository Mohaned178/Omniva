import { Injectable } from '@nestjs/common';
import type { LifeModule } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** The fields that hold the name of whoever a record is with: a provider, an insurer, a club. */
const NAME_FIELD_KEYS = ['provider', 'service', 'insurer', 'organisation'] as const;

/** A record and every name it answers to. */
export interface NamedRecord {
  readonly id: string;
  readonly names: readonly string[];
}

/**
 * Records core's interface for Capture suggestions: which records in an area a Capture may
 * be about, and the names they go by, inside the caller's scoped transaction.
 */
@Injectable()
export class RecordNames {
  /** The records in use in the area, by title and by who they are with. */
  async inUseIn(
    transaction: DatabaseTransaction,
    workspaceId: string,
    module: LifeModule,
  ): Promise<readonly NamedRecord[]> {
    const records = await transaction.record.findMany({
      where: { workspaceId, homeModule: module, isArchived: false },
      select: { id: true, title: true, fields: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return records.map(({ id, title, fields }) => ({
      id,
      names: [title, ...NAME_FIELD_KEYS.flatMap((key) => nameIn(fields, key))],
    }));
  }
}

function nameIn(fields: unknown, key: string): readonly string[] {
  if (typeof fields !== 'object' || fields === null) return [];
  const value = (fields as Record<string, unknown>)[key];
  return typeof value === 'string' && value.trim() !== '' ? [value] : [];
}
