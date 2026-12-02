import { Injectable } from '@nestjs/common';
import { searchTermsOf } from '@omniva/domain-rules';
import type { SearchHit, SearchQuery, SearchResults } from '@omniva/schemas';
import { CaptureSearch } from '../capture/capture-search.js';
import { AttachedFiles } from '../files/attached-files.js';
import { CaptureFiles } from '../files/capture-files.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { RecordSearch } from '../records/record-search.js';

/**
 * A member finding anything in their workspace in seconds (spec I127, I128): records by title,
 * Type, tag, fields and the titles of what they are linked to, and Captures waiting in the
 * Inbox, each with what is attached to it. Search keeps no index of its own: it asks the
 * modules that own the data, so what it finds is always what is there now (ADR 0008).
 */
@Injectable()
export class Searching {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly records: RecordSearch,
    private readonly captures: CaptureSearch,
    private readonly recordFiles: AttachedFiles,
    private readonly captureFiles: CaptureFiles,
  ) {}

  async find(access: WorkspaceAccess, query: SearchQuery): Promise<SearchResults> {
    const terms = searchTermsOf(query.q);
    const { workspaceId } = access;
    return this.database.$scopedTransaction(access, async (transaction) => {
      const records = await this.records.find(transaction, workspaceId, terms, query);
      // A Type or tag narrows the search to records: a Capture has neither.
      const isNarrowed = query.typeKey !== undefined || query.tag !== undefined;
      const captures = isNarrowed ? [] : await this.captures.find(transaction, workspaceId, terms);
      const [filesOfRecords, filesOfCaptures] = await Promise.all([
        this.recordFiles.ofRecords(
          transaction,
          workspaceId,
          records.map(({ id }) => id),
        ),
        this.captureFiles.heldBy(
          transaction,
          workspaceId,
          captures.map(({ id }) => id),
        ),
      ]);
      const hits: SearchHit[] = [
        ...records.map(
          (record): SearchHit => ({
            kind: 'record',
            recordId: record.id,
            title: record.title,
            typeKey: record.typeKey,
            homeModule: record.homeModule,
            isArchived: record.isArchived,
            tags: [...record.tags],
            files: [...(filesOfRecords.get(record.id) ?? [])],
            links: [...record.links],
          }),
        ),
        ...captures.map(
          (capture): SearchHit => ({
            kind: 'capture',
            captureId: capture.id,
            text: capture.text,
            emailSubject: capture.emailSubject,
            files: [...(filesOfCaptures.get(capture.id) ?? [])],
            capturedAt: capture.capturedAt.toISOString(),
          }),
        ),
      ];
      return { hits };
    });
  }
}
