import { Injectable } from '@nestjs/common';
import { zipSync } from 'fflate';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { FileStorage } from '../platform/storage/file-storage.js';
import { RecordFileAttachments } from '../records/record-file-attachments.js';
import { entryNamesOf } from './document-pack-names.js';

/** A Document pack ready to save. */
export interface DocumentPack {
  readonly zip: Uint8Array;
}

/**
 * A member downloading the files of a record, and of the Documents linked to it, together as
 * one ZIP: the claim pack of an Item, the trip pack of a Plan (GLOSSARY.md, Document pack).
 */
@Injectable()
export class DocumentPacks {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly storage: FileStorage,
    private readonly records: RecordFileAttachments,
  ) {}

  /** Only files the scan cleared are in it; one still scanning or found infected is left out. */
  async of(access: WorkspaceAccess, recordId: string): Promise<DocumentPack> {
    const files = await this.database.$scopedTransaction(access, async (transaction) => {
      const recordIds = await this.records.packRecordIds(transaction, access, recordId);
      return transaction.storedFile.findMany({
        where: {
          workspaceId: access.workspaceId,
          recordId: { in: [...recordIds] },
          status: 'available',
        },
        orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
        select: { name: true, objectKey: true },
      });
    });
    const names = entryNamesOf(files.map(({ name }) => name));
    const entries: Record<string, Uint8Array> = {};
    for (const [index, { objectKey }] of files.entries()) {
      entries[names[index] ?? objectKey] = await bytesOf(await this.storage.read(objectKey));
    }
    return { zip: zipSync(entries, { level: 0 }) };
  }
}

async function bytesOf(stream: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}
