import { Injectable } from '@nestjs/common';
import { calendarDateOf, dayNumberOf, dayOfIso, isoDayOf } from '@omniva/domain-rules';
import type { Digest, DigestKeyDateEntry, LatestDigest } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { RecordSummaries } from '../../records/record-summaries.js';
import { isQuietDigest } from './digest-content.js';
import { StoredDigestEntriesSchema, type StoredDigestEntries } from './stored-digest-entries.js';

/** A member reading the latest digest in the app, with the records it names as they are now. */
@Injectable()
export class LatestDigestOfWorkspace {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly summaries: RecordSummaries,
  ) {}

  /**
   * The latest digest sent, or none yet. A digest a quiet week left unsent, because the user
   * turned its line off, is not among them. The titles are the records' own now, and an entry
   * whose record has since been deleted is left out (ADR 0004).
   */
  async get(access: WorkspaceAccess): Promise<LatestDigest> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const stored = await transaction.digest.findFirst({
        where: { workspaceId: access.workspaceId, isSuppressed: false },
        orderBy: { dueOn: 'desc' },
        select: { id: true, dueOn: true, cadence: true, entries: true },
      });
      if (stored === null) return { digest: null };
      const entries = StoredDigestEntriesSchema.parse(stored.entries);
      const titles = await this.summaries.titlesOf(
        transaction,
        access.workspaceId,
        recordIdsIn(entries),
      );
      return { digest: digestOf(stored, entries, titles) };
    });
  }
}

function recordIdsIn(entries: StoredDigestEntries): readonly string[] {
  return [
    ...entries.comingUp.map(({ recordId }) => recordId),
    ...entries.decisions.map(({ recordId }) => recordId),
    ...entries.connectionSuggestions.map(({ recordId }) => recordId),
  ];
}

function digestOf(
  stored: { readonly id: string; readonly dueOn: Date; readonly cadence: Digest['cadence'] },
  entries: StoredDigestEntries,
  titles: ReadonlyMap<string, string>,
): Digest {
  const dueOn = calendarDateOf(stored.dueOn);
  const keyDate = (reference: StoredDigestEntries['comingUp'][number]): DigestKeyDateEntry[] => {
    const recordTitle = titles.get(reference.recordId);
    if (recordTitle === undefined) return [];
    const daysUntil = dayNumberOf(dayOfIso(reference.date)) - dayNumberOf(dueOn);
    return [{ ...reference, recordTitle, daysUntil }];
  };
  const content = {
    comingUp: entries.comingUp.flatMap(keyDate),
    decisions: entries.decisions.flatMap(keyDate),
    inboxCaptures: entries.inboxCaptures,
    connectionSuggestions: entries.connectionSuggestions.flatMap((suggestion) => {
      const recordTitle = titles.get(suggestion.recordId);
      return recordTitle === undefined ? [] : [{ ...suggestion, recordTitle }];
    }),
    insight: entries.insight,
    leftOut: entries.leftOut,
  };
  return {
    id: stored.id,
    dueOn: isoDayOf(dueOn),
    cadence: stored.cadence,
    // What the digest said when it came, not what is left of it: deleting a record later does
    // not turn a busy week into a quiet one.
    isQuietWeek: isQuietDigest(entries),
    ...content,
  };
}
