import { Injectable } from '@nestjs/common';
import { RecordFieldsSchema, type RecordFields, type TypeDefinition } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { KeyHolder } from '../platform/encryption/key-holder.js';
import { openBytes, sealBytes } from '../platform/encryption/sealed-bytes.js';

/** A record's fields as they are stored: the Sensitive ones apart, encrypted together. */
export interface StoredFields {
  readonly fields: RecordFields;
  /** Null when the record holds no Sensitive field. */
  readonly sealedFields: Uint8Array<ArrayBuffer> | null;
}

/** What a record's stored fields are read from. */
export interface SealedRecord {
  readonly id: string;
  readonly fields: unknown;
  readonly sealedFields: Uint8Array | null;
}

/** The keys of the Type's Sensitive fields (GLOSSARY.md). */
export function sensitiveKeysOf(type: TypeDefinition): ReadonlySet<string> {
  return new Set(
    type.fields.filter(({ isSensitive }) => isSensitive === true).map(({ key }) => key),
  );
}

/**
 * A record's Sensitive fields, encrypted with the Workspace key (ADR 0013). They are stored
 * apart from its other fields, so nothing that reads or searches those can see them; only a
 * record shown to a member opens them.
 */
@Injectable()
export class SensitiveFields {
  constructor(private readonly keys: KeyHolder) {}

  /** The fields as they are to be stored, with the Type's Sensitive ones encrypted. */
  async seal(
    transaction: DatabaseTransaction,
    record: { readonly workspaceId: string; readonly id: string; readonly type: TypeDefinition },
    fields: RecordFields,
  ): Promise<StoredFields> {
    const sensitiveKeys = sensitiveKeysOf(record.type);
    const sensitive = Object.entries(fields).filter(([key]) => sensitiveKeys.has(key));
    const others = Object.fromEntries(
      Object.entries(fields).filter(([key]) => !sensitiveKeys.has(key)),
    );
    if (sensitive.length === 0) return { fields: others, sealedFields: null };
    const key = await this.keys.keyIn(transaction, record.workspaceId);
    const plaintext = Buffer.from(JSON.stringify(Object.fromEntries(sensitive)));
    return {
      fields: others,
      sealedFields: new Uint8Array(sealBytes(key, plaintext, contextOf(record.id))),
    };
  }

  /** Every record's fields, its Sensitive ones opened; the key is fetched once for them all. */
  async open(
    transaction: DatabaseTransaction,
    workspaceId: string,
    records: readonly SealedRecord[],
  ): Promise<readonly RecordFields[]> {
    const isAnySealed = records.some(({ sealedFields }) => sealedFields !== null);
    const key = isAnySealed ? await this.keys.keyIn(transaction, workspaceId) : undefined;
    return records.map(({ id, fields, sealedFields }) => {
      // Written only after validation against the Type, but JSON comes back untyped (§4).
      const others = RecordFieldsSchema.parse(fields);
      if (sealedFields === null || key === undefined) return others;
      const opened = openBytes(key, sealedFields, contextOf(id)).toString();
      return { ...others, ...RecordFieldsSchema.parse(JSON.parse(opened)) };
    });
  }
}

/** Binds the encrypted fields to their record, so they open on no other. */
function contextOf(recordId: string): string {
  return `record ${recordId} sensitive fields`;
}
