import { Injectable } from '@nestjs/common';
import { Clock } from '../../platform/clock/clock.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { MalwareScanner } from '../../platform/scanning/malware-scanner.js';
import { WorkspaceKeyShredded } from '../../platform/encryption/workspace-key-shredded.js';
import { EncryptedFileStorage } from '../../platform/storage/encrypted-file-storage.js';
import { PREVIEW_SIGNATURE_BYTES, previewTypeOf } from '../preview-type.js';
import type { FileScanJob } from './file-scan-queue.js';

/**
 * Worker side: scans an uploaded file before it becomes available (spec, D5). Only a scan that
 * finished and found nothing makes a file available; a scan that cannot finish throws, so the
 * job is retried and the file stays unavailable. Safe to run again for the same file.
 */
@Injectable()
export class FileScans {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly storage: EncryptedFileStorage,
    private readonly scanner: MalwareScanner,
    private readonly clock: Clock,
  ) {}

  async scan({ workspaceId, fileId }: FileScanJob): Promise<void> {
    const scope = { workspaceId };
    const file = await this.database.$scopedTransaction(scope, (transaction) =>
      transaction.storedFile.findFirst({
        where: { id: fileId, workspaceId },
        select: { status: true, objectKey: true },
      }),
    );
    // A file that is gone needs no scan. One already scanned keeps its verdict, so a job
    // delivered twice does nothing the second time.
    if (file === null || file.status === 'available') return;
    if (file.status === 'infected') return this.storage.remove(file.objectKey);

    const bytes = await this.storage.read(workspaceId, file.objectKey).catch(unlessShredded);
    // A workspace whose key is shredded is being deleted, and its files with it.
    if (bytes === undefined) return;
    const firstBytes = { bytes: Buffer.alloc(0) };
    const verdict = await this.scanner.scan(keepingFirstBytes(bytes, firstBytes));
    const scannedAt = this.clock.now();
    if (verdict === 'infected') {
      await this.record(scope, fileId, { status: 'infected', previewType: null, scannedAt });
      await this.storage.remove(file.objectKey);
      return;
    }
    const previewType = previewTypeOf(firstBytes.bytes);
    await this.record(scope, fileId, { status: 'available', previewType, scannedAt });
  }

  /** Records the verdict only on a file still waiting for it. */
  private async record(
    scope: { readonly workspaceId: string },
    fileId: string,
    verdict: {
      readonly status: 'available' | 'infected';
      readonly previewType: string | null;
      readonly scannedAt: Date;
    },
  ): Promise<void> {
    await this.database.$scopedTransaction(scope, (transaction) =>
      transaction.storedFile.updateMany({
        where: { id: fileId, workspaceId: scope.workspaceId, status: 'scanning' },
        data: verdict,
      }),
    );
  }
}

function unlessShredded(error: unknown): undefined {
  if (error instanceof WorkspaceKeyShredded) return undefined;
  throw error;
}

/** Passes the bytes on to the scan, keeping the first few that tell what kind of file it is. */
async function* keepingFirstBytes(
  source: AsyncIterable<Buffer>,
  kept: { bytes: Buffer },
): AsyncGenerator<Buffer> {
  for await (const chunk of source) {
    if (kept.bytes.length < PREVIEW_SIGNATURE_BYTES) {
      kept.bytes = Buffer.concat([kept.bytes, chunk]).subarray(0, PREVIEW_SIGNATURE_BYTES);
    }
    yield chunk;
  }
}
