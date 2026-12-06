import { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { Clock } from '../../platform/clock/clock.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { WorkspaceKeyShredded } from '../../platform/encryption/workspace-key-shredded.js';
import { EncryptedFileStorage } from '../../platform/storage/encrypted-file-storage.js';
import { FullExportBuilder } from './full-export-builder.js';
import { FULL_EXPORT_LIFE_MS } from './full-export-policy.js';
import type { FullExportJob } from './full-export-queue.js';

/**
 * Worker side: makes the ZIP of a requested export, keeps it in storage and marks the export
 * ready. Safe to run again for the same export: one already ready is left alone, and a ZIP
 * made twice overwrites itself under its one key (ADR 0012).
 */
@Injectable()
export class FullExportJobRunner {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly builder: FullExportBuilder,
    private readonly storage: EncryptedFileStorage,
    private readonly clock: Clock,
  ) {}

  async run({ workspaceId, exportId }: FullExportJob): Promise<void> {
    const scope = { workspaceId };
    const pending = await this.database.$scopedTransaction(scope, (transaction) =>
      transaction.fullExport.findFirst({
        where: { id: exportId, workspaceId, status: 'preparing' },
        select: { objectKey: true },
      }),
    );
    if (pending === null) return;

    const zip = await this.builder.build(workspaceId).catch(unlessShredded);
    // A workspace whose key is shredded is being deleted, and its export with it.
    if (zip === undefined) return;
    await this.storage.put(
      workspaceId,
      pending.objectKey,
      Readable.from([Buffer.from(zip)]),
      zip.length,
    );

    const readyAt = this.clock.now();
    await this.database.$scopedTransaction(scope, (transaction) =>
      transaction.fullExport.updateMany({
        where: { id: exportId, workspaceId, status: 'preparing' },
        data: {
          status: 'ready',
          readyAt,
          expiresAt: new Date(readyAt.getTime() + FULL_EXPORT_LIFE_MS),
          sizeBytes: zip.length,
        },
      }),
    );
  }
}

function unlessShredded(error: unknown): undefined {
  if (error instanceof WorkspaceKeyShredded) return undefined;
  throw error;
}
