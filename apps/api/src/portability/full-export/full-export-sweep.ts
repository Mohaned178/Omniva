import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../platform/clock/clock.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { RepeatingCheck } from '../../platform/jobs/repeating-check.js';
import { EncryptedFileStorage } from '../../platform/storage/encrypted-file-storage.js';
import { MS_PER_MINUTE } from './full-export-policy.js';

const SWEEP_INTERVAL_MS = 10 * MS_PER_MINUTE;

/**
 * The worker's sweep that takes a ZIP out of storage once its time has passed. A download is
 * refused from the moment the time ends, whether or not the sweep has run (full-export-view),
 * so this only keeps the user's data from lingering.
 */
@Injectable()
export class FullExportSweep extends RepeatingCheck {
  protected readonly logger = new Logger(FullExportSweep.name);
  protected readonly name = 'export sweep';
  protected readonly intervalMs = SWEEP_INTERVAL_MS;

  constructor(
    private readonly database: ScopedDatabase,
    private readonly storage: EncryptedFileStorage,
    private readonly clock: Clock,
  ) {
    super();
  }

  protected async perform(): Promise<void> {
    const now = this.clock.now();
    const expired = await this.database.$scopedTransaction(
      { task: 'full-exports.find-expired' },
      (transaction) =>
        transaction.fullExport.findMany({
          where: { removedAt: null, status: 'ready', expiresAt: { lte: now } },
          select: { id: true, workspaceId: true, objectKey: true },
        }),
    );
    for (const { id, workspaceId, objectKey } of expired) {
      await this.storage.remove(objectKey);
      await this.database.$scopedTransaction({ workspaceId }, (transaction) =>
        transaction.fullExport.updateMany({
          where: { id, workspaceId, removedAt: null },
          data: { removedAt: now },
        }),
      );
    }
  }
}
