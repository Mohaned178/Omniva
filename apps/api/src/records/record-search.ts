import { Injectable } from '@nestjs/common';
import { prefixQueryOf } from '@omniva/domain-rules';
import type { LifeModule, LinkedRecord } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { LINKED_RECORD_SELECT } from './links/linked-record-select.js';

/** More answers than this are noise: the user narrows the question instead. */
const MAX_FOUND_RECORDS = 50;

/** A record that answers a search, with the records linked to it. */
export interface FoundRecord {
  readonly id: string;
  readonly title: string;
  readonly typeKey: string;
  readonly homeModule: LifeModule;
  readonly isArchived: boolean;
  readonly tags: readonly string[];
  readonly links: readonly LinkedRecord[];
}

/** What narrows a search to one Type or one tag. */
export interface RecordSearchFilters {
  readonly typeKey?: string | undefined;
  readonly tag?: string | undefined;
}

/**
 * Records core's interface for Search: the records whose words answer a question, inside the
 * caller's scoped transaction. Nothing is stored for it: the words are read from the records
 * as they are now, so a rename, a new link or a deletion is reflected at once (ADR 0008).
 *
 * A record's words are its title, its Type, its tags, its field values and the titles of the
 * records linked to it. Sensitive fields are sealed, so they are never among them (ADR 0013).
 */
@Injectable()
export class RecordSearch {
  /**
   * The records whose words start with every one of the terms, best match first. Archived
   * records are included: archiving puts a record away, it does not lose it.
   */
  async find(
    transaction: DatabaseTransaction,
    workspaceId: string,
    terms: readonly string[],
    filters: RecordSearchFilters,
  ): Promise<readonly FoundRecord[]> {
    if (terms.length === 0) return [];
    const query = prefixQueryOf(terms);
    const typeKey = filters.typeKey ?? null;
    const tag = filters.tag?.toLowerCase() ?? null;
    const ranked = await transaction.$queryRaw<{ id: string }[]>`
      SELECT r.id
      FROM record r
      LEFT JOIN custom_type ct ON ct.workspace_id = r.workspace_id AND ct.key = r.type_key
      CROSS JOIN LATERAL (
        SELECT
          setweight(to_tsvector('simple', search_text(r.title)), 'A')
          || setweight(to_tsvector('simple', search_text(concat_ws(' ',
               replace(r.type_key, '_', ' '),
               ct.definition ->> 'name',
               array_to_string(r.tags, ' ')))), 'B')
          || setweight(to_tsvector('simple', search_text(concat_ws(' ',
               (SELECT string_agg(f.value, ' ') FROM jsonb_each_text(r.fields) f),
               (SELECT string_agg(concat_ws(' ', c ->> 'label', c ->> 'value'), ' ')
                  FROM jsonb_array_elements(r.custom_fields) c)))), 'C')
          || setweight(to_tsvector('simple', search_text(coalesce((
               SELECT string_agg(other.title, ' ')
               FROM link l
               JOIN record other ON other.workspace_id = l.workspace_id
                AND other.id = CASE WHEN l.from_record_id = r.id THEN l.to_record_id ELSE l.from_record_id END
               WHERE l.workspace_id = r.workspace_id
                 AND (l.from_record_id = r.id OR l.to_record_id = r.id)), ''))), 'D')
          AS words
      ) found
      WHERE r.workspace_id = ${workspaceId}
        AND (${typeKey}::text IS NULL OR r.type_key = ${typeKey})
        AND (${tag}::text IS NULL OR ${tag} = ANY (r.tags))
        AND found.words @@ to_tsquery('simple', ${query})
      ORDER BY ts_rank(found.words, to_tsquery('simple', ${query})) DESC, r.title ASC, r.id ASC
      LIMIT ${MAX_FOUND_RECORDS}`;
    return this.found(
      transaction,
      workspaceId,
      ranked.map(({ id }) => id),
    );
  }

  private async found(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordIds: readonly string[],
  ): Promise<readonly FoundRecord[]> {
    const [records, links] = await Promise.all([
      transaction.record.findMany({
        where: { workspaceId, id: { in: [...recordIds] } },
        select: {
          id: true,
          title: true,
          typeKey: true,
          homeModule: true,
          isArchived: true,
          tags: true,
        },
      }),
      transaction.link.findMany({
        where: {
          workspaceId,
          OR: [{ fromRecordId: { in: [...recordIds] } }, { toRecordId: { in: [...recordIds] } }],
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          fromRecordId: true,
          toRecordId: true,
          from: { select: LINKED_RECORD_SELECT },
          to: { select: LINKED_RECORD_SELECT },
        },
      }),
    ]);
    const linkedTo = new Map<string, LinkedRecord[]>();
    for (const link of links) {
      linkedTo.set(link.fromRecordId, [...(linkedTo.get(link.fromRecordId) ?? []), link.to]);
      linkedTo.set(link.toRecordId, [...(linkedTo.get(link.toRecordId) ?? []), link.from]);
    }
    const byId = new Map(records.map((record) => [record.id, record]));
    return recordIds.flatMap((id) => {
      const record = byId.get(id);
      return record ? [{ ...record, links: linkedTo.get(id) ?? [] }] : [];
    });
  }
}
