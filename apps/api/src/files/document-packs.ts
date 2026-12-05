import { Injectable } from '@nestjs/common';
import { zipSync } from 'fflate';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { EncryptedFileStorage } from '../platform/storage/encrypted-file-storage.js';
import { RecordFileAttachments } from '../records/record-file-attachments.js';
import { withEntryNames } from './document-pack-names.js';

/**
 * A member downloading the files of a record, and of the Documents linked to it, together as
 * one ZIP: the claim pack of an Item, the trip pack of a Plan (GLOSSARY.md, Document pack).
 */
@Injectable()
export class DocumentPacks {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly storage: EncryptedFileStorage,
    private readonly records: RecordFileAttachments,
  ) {}

  /** Only files the scan cleared are in it; one still scanning or found infected is left out. */
  async of(access: WorkspaceAccess, recordId: string): Promise<Uint8Array> {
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
    const entries: Record<string, Uint8Array> = {};
    for (const { entryName, objectKey } of withEntryNames(files)) {
      entries[entryName] = await bytesOf(await this.storage.read(access.workspaceId, objectKey));
    }
    return zipSync(entries, { level: 0 });
  }
}

async function bytesOf(stream: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}
