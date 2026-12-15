import { Injectable } from '@nestjs/common';
import { prefixQueryOf } from '@omniva/domain-rules';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** More answers than this are noise: the user narrows the question instead. */
const MAX_FOUND_CAPTURES = 20;

/** A Capture that answers a search. */
export interface FoundCapture {
  readonly id: string;
  readonly text: string | null;
  readonly emailSubject: string | null;
  readonly capturedAt: Date;
}

/**
 * Capture & Ingestion's interface for Search: the Captures still waiting in the Inbox whose
 * words answer a question, inside the caller's scoped transaction. A sorted Capture is the
 * record it became, which search finds as a record. Finding one makes nothing: a Capture has
 * no reminder, calendar entry or total until it is sorted (ADR 0005).
 */
@Injectable()
export class CaptureSearch {
  /** The Captures in the Inbox whose text, forwarded subject or sender start with every term, newest first. */
  async find(
    transaction: DatabaseTransaction,
    workspaceId: string,
    terms: readonly string[],
  ): Promise<readonly FoundCapture[]> {
    if (terms.length === 0) return [];
    const query = prefixQueryOf(terms);
    return transaction.$queryRaw<FoundCapture[]>`
      SELECT c.id,
             c.text,
             c.email_subject AS "emailSubject",
             c.captured_at AS "capturedAt"
      FROM capture c
      WHERE c.workspace_id = ${workspaceId}
        AND c.sorted_at IS NULL
        AND to_tsvector('simple', search_text(concat_ws(' ', c.text, c.email_subject, c.email_sender)))
              @@ to_tsquery('simple', ${query})
      ORDER BY c.captured_at DESC, c.id ASC
      LIMIT ${MAX_FOUND_CAPTURES}`;
  }
}
