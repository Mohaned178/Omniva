import { addCalendarDays } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import type { KeyDateReader } from '../../records/key-dates/key-date-reader.js';

/** How far ahead the insights look. */
const INSIGHT_LOOKAHEAD_DAYS = 90;
/** One renewal is a date; several together are worth a sentence. */
const MIN_RENEWALS_TO_MENTION = 2;

/** What an insight rule reads: the workspace as it is today. */
export interface InsightContext {
  readonly transaction: DatabaseTransaction;
  readonly workspaceId: string;
  readonly today: CalendarDate;
  readonly keyDates: KeyDateReader;
}

/**
 * A rule that may give the digest its one short insight (spec E60): a fact worked out from
 * records, with no content of any record in it. Rules are tried in order and the first to
 * answer wins; a new rule is a new entry here (CODING_STANDARDS §3).
 */
export interface DigestInsightRule {
  readonly id: string;
  insight(context: InsightContext): Promise<string | undefined>;
}

const MANY_COMMITMENTS_RENEW: DigestInsightRule = {
  id: 'commitments-renewing-soon',
  async insight({ transaction, workspaceId, today, keyDates }) {
    const dated = await keyDates.datedWithin(transaction, workspaceId, {
      from: today,
      to: addCalendarDays(today, INSIGHT_LOOKAHEAD_DAYS),
      block: 'obligation',
      lifecycleState: 'active',
    });
    const commitments = new Set(dated.map(({ recordId }) => recordId)).size;
    return commitments < MIN_RENEWALS_TO_MENTION
      ? undefined
      : `${String(commitments)} commitments renew or end in the next ${String(INSIGHT_LOOKAHEAD_DAYS)} days.`;
  },
};

const DOCUMENTS_EXPIRING: DigestInsightRule = {
  id: 'documents-expiring-soon',
  async insight({ transaction, workspaceId, today, keyDates }) {
    const dated = await keyDates.datedWithin(transaction, workspaceId, {
      from: today,
      to: addCalendarDays(today, INSIGHT_LOOKAHEAD_DAYS),
      block: 'document',
      lifecycleState: 'valid',
    });
    const documents = new Set(dated.map(({ recordId }) => recordId)).size;
    if (documents === 0) return undefined;
    const noun = documents === 1 ? 'document expires' : 'documents expire';
    return `${String(documents)} ${noun} in the next ${String(INSIGHT_LOOKAHEAD_DAYS)} days.`;
  },
};

export const DIGEST_INSIGHT_RULES: readonly DigestInsightRule[] = [
  MANY_COMMITMENTS_RENEW,
  DOCUMENTS_EXPIRING,
];
