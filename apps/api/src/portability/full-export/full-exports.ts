import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  FileLink,
  FullExport,
  FullExportContentQuery,
  FullExportList,
  RequestFullExport,
} from '@omniva/schemas';
import type { Readable } from 'node:stream';
import { ExportedFiles } from '../../files/exported-files.js';
import type { ClientContext } from '../../identity/client-context.js';
import type { SignedInUser } from '../../identity/authentication.js';
import { Reauthentication } from '../../identity/reauthentication.js';
import { SecurityLog } from '../../identity/security-log/security-log.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { EncryptedFileStorage } from '../../platform/storage/encrypted-file-storage.js';
import { FullExportExpired } from './errors/full-export-expired.js';
import { FullExportNotFound } from './errors/full-export-not-found.js';
import { FullExportNotReady } from './errors/full-export-not-ready.js';
import { FULL_EXPORT_QUEUE, type FullExportJob } from './full-export-queue.js';
import { FullExportLinks } from './full-export-links.js';
import { FULL_EXPORTS_SHOWN } from './full-export-policy.js';
import { fullExportViewOf } from './full-export-view.js';
import { FULL_EXPORT_SELECT, type StoredFullExport } from './stored-full-export.js';

/** What a download opens: the ZIP's bytes and its size. */
export interface FullExportContent {
  readonly bytes: Readable;
  readonly sizeBytes: number;
}

/**
 * A member taking everything out (GLOSSARY.md, Full export; spec L137). Asking takes
 * Re-authentication, and the request, the job that prepares the ZIP and the Security log entry
 * with its email are saved together, so an export never starts unannounced (spec A15, A17).
 */
@Injectable()
export class FullExports {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly clock: Clock,
    private readonly jobs: JobQueue,
    private readonly storage: EncryptedFileStorage,
    private readonly links: FullExportLinks,
    private readonly reauthentication: Reauthentication,
    private readonly securityLog: SecurityLog,
    private readonly files: ExportedFiles,
  ) {}

  async request(
    access: WorkspaceAccess,
    user: SignedInUser,
    proof: RequestFullExport,
    client: ClientContext,
  ): Promise<FullExport> {
    await this.reauthentication.confirm(user, proof, client);
    const requested = await this.database.$scopedTransaction(access, async (transaction) => {
      const created = await transaction.fullExport.create({
        data: {
          id: randomUUID(),
          workspaceId: access.workspaceId,
          requestedBy: access.userId,
          status: 'preparing',
          requestedAt: this.clock.now(),
          objectKey: this.files.newObjectKey(access.workspaceId),
        },
        select: FULL_EXPORT_SELECT,
      });
      const job: FullExportJob = { workspaceId: access.workspaceId, exportId: created.id };
      await this.jobs.sendWithin(transaction, FULL_EXPORT_QUEUE, job);
      await this.securityLog.recordWithin(transaction, access.userId, {
        kind: 'full-export-made',
        device: client.device,
        notice: {},
      });
      return created;
    });
    return this.viewOf(requested);
  }

  async list(access: WorkspaceAccess): Promise<FullExportList> {
    const rows = await this.database.$scopedTransaction(access, (transaction) =>
      transaction.fullExport.findMany({
        where: { workspaceId: access.workspaceId },
        orderBy: [{ requestedAt: 'desc' }, { id: 'asc' }],
        take: FULL_EXPORTS_SHOWN,
        select: FULL_EXPORT_SELECT,
      }),
    );
    return { exports: rows.map((row) => this.viewOf(row)) };
  }

  async get(access: WorkspaceAccess, exportId: string): Promise<FullExport> {
    const row = await this.database.$scopedTransaction(access, (transaction) =>
      this.stored(transaction, access, exportId),
    );
    return this.viewOf(row);
  }

  async downloadLink(access: WorkspaceAccess, exportId: string): Promise<FileLink> {
    await this.downloadable(access, exportId);
    return this.links.linkTo({ workspaceId: access.workspaceId, exportId });
  }

  async content(
    access: WorkspaceAccess,
    exportId: string,
    query: FullExportContentQuery,
  ): Promise<FullExportContent> {
    this.links.assertValid({ workspaceId: access.workspaceId, exportId }, query);
    const row = await this.downloadable(access, exportId);
    return {
      bytes: await this.storage.read(access.workspaceId, row.objectKey),
      sizeBytes: row.sizeBytes ?? 0,
    };
  }

  /**
   * Ends, inside the caller's transaction, every export of the workspace still downloadable, as
   * a record's Deletion does: each ZIP made before it still holds the record (ADR 0004). The
   * sweep then takes the ZIPs out of storage.
   */
  async endDownloadableIn(transaction: DatabaseTransaction, workspaceId: string): Promise<void> {
    const now = this.clock.now();
    await transaction.fullExport.updateMany({
      where: { workspaceId, status: 'ready', removedAt: null, expiresAt: { gt: now } },
      data: { expiresAt: now },
    });
  }

  /** The export, if it is ready and its time has not passed. */
  private async downloadable(access: WorkspaceAccess, exportId: string): Promise<StoredFullExport> {
    const row = await this.database.$scopedTransaction(access, (transaction) =>
      this.stored(transaction, access, exportId),
    );
    const { status } = this.viewOf(row);
    if (status === 'expired') throw new FullExportExpired('This export is no longer available.');
    if (status !== 'ready') throw new FullExportNotReady('The export is not ready yet.');
    return row;
  }

  private async stored(
    transaction: DatabaseTransaction,
    access: Pick<WorkspaceAccess, 'workspaceId'>,
    exportId: string,
  ): Promise<StoredFullExport> {
    const row = await transaction.fullExport.findFirst({
      where: { id: exportId, workspaceId: access.workspaceId },
      select: FULL_EXPORT_SELECT,
    });
    if (row === null) throw new FullExportNotFound('No such export.');
    return row;
  }

  private viewOf(row: StoredFullExport): FullExport {
    return fullExportViewOf(row, this.clock.now());
  }
}
